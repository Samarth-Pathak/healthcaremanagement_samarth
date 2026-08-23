import { prisma } from '../../config/db.js';
import { AppointmentStatus, Role, Prisma } from '@prisma/client';
import {
  NotFoundError,
  ConflictError,
  BadRequestError,
  ForbiddenError,
} from '../../utils/errors.js';
import {
  HoldSlotInput,
  BookAppointmentInput,
  CancelAppointmentInput,
  RescheduleAppointmentInput,
} from '../../validators/appointmentValidator.js';
import { TokenPayload } from '../auth/authService.js';
import { VisitService } from '../visits/visitService.js';
import { SlotEngine } from '../slots/slotEngine.js';
import { NotificationService } from '../notifications/notificationService.js';
import { queueCalendarSync } from '../../jobs/calendarQueue.js';

export class AppointmentService {
  private static async validateRequestedSlot(
    tx: Prisma.TransactionClient,
    doctorId: string,
    appointmentDate: Date,
    startTime: string,
    endTime: string
  ) {
    const doctor = await tx.doctorProfile.findUnique({
      where: { id: doctorId },
      include: { workingHours: true },
    });

    if (!doctor) {
      throw new NotFoundError('DOCTOR_NOT_FOUND', 'Doctor profile not found.');
    }

    const dayOfWeek = appointmentDate.getUTCDay();
    const requestedWindow = { startTime, endTime };
    const isConfiguredSlot = doctor.workingHours
      .filter((hours) => hours.dayOfWeek === dayOfWeek)
      .some((hours) =>
        SlotEngine.generateTimeWindows(
          hours.startTime,
          hours.endTime,
          doctor.slotDurationMinutes
        ).some(
          (slot) =>
            slot.startTime === requestedWindow.startTime &&
            slot.endTime === requestedWindow.endTime
        )
      );

    if (!isConfiguredSlot) {
      throw new ConflictError(
        'SLOT_NOT_AVAILABLE',
        'The requested time is not an available slot in the doctor\'s schedule.'
      );
    }

    const today = new Date();
    today.setUTCHours(0, 0, 0, 0);
    if (appointmentDate < today) {
      throw new ConflictError('SLOT_IN_PAST', 'Appointments must be scheduled for today or a future date.');
    }

    if (appointmentDate.getTime() === today.getTime()) {
      const nowMinutes = new Date().getUTCHours() * 60 + new Date().getUTCMinutes();
      if (SlotEngine.timeToMinutes(startTime) <= nowMinutes) {
        throw new ConflictError('SLOT_IN_PAST', 'The requested appointment time has already passed.');
      }
    }
  }

  /**
   * Temporarily hold a slot for 10 minutes
   */
  static async holdSlot(data: HoldSlotInput, patientId: string) {
    const targetDate = new Date(`${data.appointmentDate}T00:00:00.000Z`);
    const holdDurationMs = 10 * 60 * 1000; // 10 minutes
    const holdExpiresAt = new Date(Date.now() + holdDurationMs);

    return prisma.$transaction(async (tx) => {
      await this.validateRequestedSlot(
        tx,
        data.doctorId,
        targetDate,
        data.startTime,
        data.endTime
      );

      // 1. Check if doctor is on leave
      const leave = await tx.doctorLeave.findFirst({
        where: { doctorId: data.doctorId, leaveDate: targetDate },
      });
      if (leave) {
        throw new ConflictError(
          'DOCTOR_ON_LEAVE',
          'The doctor is on leave on the selected date.'
        );
      }

      // 2. Lock and check existing active slots
      const existing = await tx.$queryRaw<
        Array<{
          id: string;
          status: string;
          holdExpiresAt: Date | null;
          heldByPatientId: string | null;
        }>
      >`
        SELECT id, status, "holdExpiresAt", "heldByPatientId"
        FROM "Appointment"
        WHERE "doctorId" = ${data.doctorId}
          AND "appointmentDate" = ${targetDate}::date
          AND "startTime" = ${data.startTime}
          AND "status" IN ('HELD', 'BOOKED')
        FOR UPDATE
      `;

      if (existing.length > 0) {
        const active = existing[0];
        const now = new Date();

        if (active.status === 'BOOKED') {
          throw new ConflictError(
            'SLOT_UNAVAILABLE',
            'This slot has already been booked.'
          );
        }

        const isHoldExpired =
          active.holdExpiresAt && new Date(active.holdExpiresAt) <= now;
        const isSamePatient = active.heldByPatientId === patientId;

        if (!isHoldExpired && !isSamePatient) {
          throw new ConflictError(
            'SLOT_HELD',
            'This slot is temporarily reserved by another patient. Please select another slot.'
          );
        }

        if (isSamePatient && !isHoldExpired) {
          // Refresh existing hold TTL
          const refreshed = await tx.appointment.update({
            where: { id: active.id },
            data: { holdExpiresAt },
          });
          return {
            holdId: refreshed.id,
            holdExpiresAt: refreshed.holdExpiresAt,
            startTime: data.startTime,
            endTime: data.endTime,
          };
        }

        if (isHoldExpired) {
          // Expire previous hold
          await tx.appointment.update({
            where: { id: active.id },
            data: { status: 'EXPIRED' },
          });
        }
      }

      // 3. Create fresh HELD appointment
      const newHold = await tx.appointment.create({
        data: {
          patientId,
          doctorId: data.doctorId,
          appointmentDate: targetDate,
          startTime: data.startTime,
          endTime: data.endTime,
          status: AppointmentStatus.HELD,
          holdExpiresAt,
          heldByPatientId: patientId,
        },
      });

      return {
        holdId: newHold.id,
        holdExpiresAt: newHold.holdExpiresAt,
        startTime: data.startTime,
        endTime: data.endTime,
      };
    });
  }

  /**
   * Confirm booking with patient symptoms (atomic transaction)
   */
  static async bookAppointment(
    data: BookAppointmentInput,
    patientId: string
  ) {
    const targetDate = new Date(`${data.appointmentDate}T00:00:00.000Z`);

    try {
      const appointmentId = await prisma.$transaction(async (tx) => {
        await this.validateRequestedSlot(
          tx,
          data.doctorId,
          targetDate,
          data.startTime,
          data.endTime
        );

        // 1. Verify doctor not on leave
        const leave = await tx.doctorLeave.findFirst({
          where: { doctorId: data.doctorId, leaveDate: targetDate },
        });
        if (leave) {
          throw new ConflictError(
            'DOCTOR_ON_LEAVE',
            'Doctor is on leave on the selected date.'
          );
        }

        // 2. Query existing active slot with row-level lock
        const existing = await tx.$queryRaw<
          Array<{
            id: string;
            status: string;
            holdExpiresAt: Date | null;
            heldByPatientId: string | null;
          }>
        >`
          SELECT id, status, "holdExpiresAt", "heldByPatientId"
          FROM "Appointment"
          WHERE "doctorId" = ${data.doctorId}
            AND "appointmentDate" = ${targetDate}::date
            AND "startTime" = ${data.startTime}
            AND "status" IN ('HELD', 'BOOKED')
          FOR UPDATE
        `;

        let appointmentId: string;

        if (existing.length > 0) {
          const active = existing[0];
          const now = new Date();

          if (data.holdId && active.id !== data.holdId) {
            throw new ConflictError(
              'HOLD_INVALID',
              'The supplied slot hold does not match the requested appointment slot.'
            );
          }

          if (active.status === 'BOOKED') {
            throw new ConflictError(
              'DOUBLE_BOOKING_CONFLICT',
              'The selected slot has already been booked by another patient.'
            );
          }

          const isHoldExpired =
            active.holdExpiresAt && new Date(active.holdExpiresAt) <= now;
          const isSamePatient = active.heldByPatientId === patientId;

          if (!isHoldExpired && !isSamePatient) {
            throw new ConflictError(
              'DOUBLE_BOOKING_CONFLICT',
              'This slot is currently held by another patient.'
            );
          }

          if (isSamePatient) {
            // Promote HELD -> BOOKED
            const updated = await tx.appointment.update({
              where: { id: active.id },
              data: {
                status: AppointmentStatus.BOOKED,
                holdExpiresAt: null,
                heldByPatientId: null,
                patientId,
              },
            });
            appointmentId = updated.id;
          } else {
            // Expired hold of another patient
            await tx.appointment.update({
              where: { id: active.id },
              data: { status: 'EXPIRED' },
            });

            const created = await tx.appointment.create({
              data: {
                patientId,
                doctorId: data.doctorId,
                appointmentDate: targetDate,
                startTime: data.startTime,
                endTime: data.endTime,
                status: AppointmentStatus.BOOKED,
              },
            });
            appointmentId = created.id;
          }
        } else {
          if (data.holdId) {
            throw new ConflictError(
              'HOLD_INVALID',
              'The supplied slot hold has expired or no longer exists.'
            );
          }

          // Create fresh BOOKED appointment
          const created = await tx.appointment.create({
            data: {
              patientId,
              doctorId: data.doctorId,
              appointmentDate: targetDate,
              startTime: data.startTime,
              endTime: data.endTime,
              status: AppointmentStatus.BOOKED,
            },
          });
          appointmentId = created.id;
        }

        // 3. Save SymptomSubmission
        await tx.symptomSubmission.upsert({
          where: { appointmentId },
          update: { symptoms: data.symptoms, submittedAt: new Date() },
          create: {
            appointmentId,
            symptoms: data.symptoms,
          },
        });

        // 4. Initialize PreVisitSummary record in PENDING state
        await tx.preVisitSummary.upsert({
          where: { appointmentId },
          update: { status: 'PENDING' },
          create: {
            appointmentId,
            status: 'PENDING',
          },
        });

        return appointmentId;
      });

      // Start AI processing after the booking response can observe PENDING.
      setImmediate(() => {
        VisitService.processPreVisitAI(appointmentId).catch((err) => {
          console.warn('Asynchronous pre-visit AI generation failed:', err.message);
        });
        NotificationService.queueBookingConfirmation(appointmentId).catch((err) => {
          console.warn('Asynchronous booking notification enqueue failed:', err.message);
        });
        queueCalendarSync(appointmentId, 'CREATE').catch((err) => {
          console.warn('Asynchronous calendar creation enqueue failed:', err.message);
        });
      });

      return appointmentId;
    } catch (err: any) {
      if (err instanceof Prisma.PrismaClientKnownRequestError) {
        if (err.code === 'P2002') {
          throw new ConflictError(
            'DOUBLE_BOOKING_CONFLICT',
            'The selected slot was just booked by another user. Please choose another slot.'
          );
        }
      }
      throw err;
    }
  }

  /**
   * Cancel an appointment
   */
  static async cancelAppointment(
    appointmentId: string,
    data: CancelAppointmentInput,
    user: TokenPayload
  ) {
    const appointment = await prisma.appointment.findUnique({
      where: { id: appointmentId },
      include: { patient: true, doctor: true },
    });

    if (!appointment) {
      throw new NotFoundError('APPOINTMENT_NOT_FOUND', 'Appointment not found.');
    }

    // Permission check
    if (user.role === Role.PATIENT && appointment.patientId !== user.patientProfileId) {
      throw new ForbiddenError('FORBIDDEN', 'You cannot cancel another patient’s appointment.');
    }
    if (user.role === Role.DOCTOR && appointment.doctorId !== user.doctorProfileId) {
      throw new ForbiddenError('FORBIDDEN', 'You cannot cancel another doctor’s appointment.');
    }

    if (appointment.status === AppointmentStatus.CANCELLED) {
      throw new BadRequestError('ALREADY_CANCELLED', 'This appointment has already been cancelled.');
    }
    if (appointment.status === AppointmentStatus.COMPLETED) {
      throw new BadRequestError('ALREADY_COMPLETED', 'Cannot cancel an already completed visit.');
    }

    const cancelled = await prisma.appointment.update({
      where: { id: appointmentId },
      data: {
        status: AppointmentStatus.CANCELLED,
        cancellationReason: data.reason,
        cancelledByRole: user.role,
      },
      include: {
        patient: true,
        doctor: true,
      },
    });

    setImmediate(() => {
      NotificationService.queueAppointmentNotice(
        appointmentId,
        'CANCELLATION',
        'HealthMonitor appointment cancelled',
        `The appointment scheduled for ${cancelled.appointmentDate.toISOString().slice(0, 10)} at ${cancelled.startTime} has been cancelled. Reason: ${data.reason}`
      ).catch((err) => console.warn('Asynchronous cancellation notification failed:', err.message));
      queueCalendarSync(appointmentId, 'DELETE').catch((err) => {
        console.warn('Asynchronous calendar deletion enqueue failed:', err.message);
      });
    });

    return cancelled;
  }

  /**
   * Reschedule an appointment to a new date and slot
   */
  static async rescheduleAppointment(
    appointmentId: string,
    data: RescheduleAppointmentInput,
    user: TokenPayload
  ) {
    const appointment = await prisma.appointment.findUnique({
      where: { id: appointmentId },
    });

    if (!appointment) {
      throw new NotFoundError('APPOINTMENT_NOT_FOUND', 'Appointment not found.');
    }

    if (user.role === Role.PATIENT && appointment.patientId !== user.patientProfileId) {
      throw new ForbiddenError('FORBIDDEN', 'You cannot reschedule another patient’s appointment.');
    }

    if (appointment.status !== AppointmentStatus.BOOKED) {
      throw new BadRequestError(
        'INVALID_STATE',
        `Cannot reschedule appointment in status '${appointment.status}'.`
      );
    }

    const newDate = new Date(`${data.newDate}T00:00:00.000Z`);

    const rescheduled = await prisma.$transaction(async (tx) => {
      await this.validateRequestedSlot(
        tx,
        appointment.doctorId,
        newDate,
        data.newStartTime,
        data.newEndTime
      );

      // Check doctor leave on new date
      const leave = await tx.doctorLeave.findFirst({
        where: { doctorId: appointment.doctorId, leaveDate: newDate },
      });
      if (leave) {
        throw new ConflictError('DOCTOR_ON_LEAVE', 'Doctor is on leave on the new selected date.');
      }

      // Check slot availability with lock
      const existing = await tx.$queryRaw<
        Array<{ id: string; status: string; holdExpiresAt: Date | null }>
      >`
        SELECT id, status, "holdExpiresAt"
        FROM "Appointment"
        WHERE "doctorId" = ${appointment.doctorId}
          AND "appointmentDate" = ${newDate}::date
          AND "startTime" = ${data.newStartTime}
          AND "id" <> ${appointmentId}
          AND "status" IN ('HELD', 'BOOKED')
        FOR UPDATE
      `;

      if (existing.length > 0) {
        const active = existing[0];
        const now = new Date();
        const isExpired = active.holdExpiresAt && new Date(active.holdExpiresAt) <= now;

        if (!isExpired) {
          throw new ConflictError('SLOT_UNAVAILABLE', 'The new requested slot is not available.');
        }

        await tx.appointment.update({
          where: { id: active.id },
          data: { status: 'EXPIRED' },
        });
      }

      // Update appointment
      return tx.appointment.update({
        where: { id: appointmentId },
        data: {
          appointmentDate: newDate,
          startTime: data.newStartTime,
          endTime: data.newEndTime,
          rescheduledFromId: appointment.id,
        },
        include: {
          doctor: true,
          patient: true,
        },
      });
    });

    setImmediate(() => {
      NotificationService.queueAppointmentNotice(
        appointmentId,
        'RESCHEDULE',
        'HealthMonitor appointment rescheduled',
        `Your appointment has been moved to ${rescheduled.appointmentDate.toISOString().slice(0, 10)} at ${rescheduled.startTime}.`
      ).catch((err) => console.warn('Asynchronous reschedule notification failed:', err.message));
      queueCalendarSync(appointmentId, 'UPDATE').catch((err) => {
        console.warn('Asynchronous calendar update enqueue failed:', err.message);
      });
    });

    return rescheduled;
  }

  /**
   * List appointments based on authenticated user role and filters
   */
  static async listAppointments(
    user: TokenPayload,
    filter?: { status?: AppointmentStatus; startDate?: string; endDate?: string }
  ) {
    const where: Prisma.AppointmentWhereInput = {};

    if (user.role === Role.PATIENT) {
      if (!user.patientProfileId) {
        throw new BadRequestError('PROFILE_MISSING', 'Patient profile not found for user.');
      }
      where.patientId = user.patientProfileId;
    } else if (user.role === Role.DOCTOR) {
      if (!user.doctorProfileId) {
        throw new BadRequestError('PROFILE_MISSING', 'Doctor profile not found for user.');
      }
      where.doctorId = user.doctorProfileId;
    }

    if (filter?.status) {
      where.status = filter.status;
    } else {
      // By default, exclude uncommitted HELD and EXPIRED slots
      where.status = { in: ['BOOKED', 'COMPLETED', 'CANCELLED'] };
    }

    if (filter?.startDate) {
      where.appointmentDate = {
        gte: new Date(`${filter.startDate}T00:00:00.000Z`),
      };
    }
    if (filter?.endDate) {
      where.appointmentDate = {
        ...(where.appointmentDate as any),
        lte: new Date(`${filter.endDate}T23:59:59.999Z`),
      };
    }

    return prisma.appointment.findMany({
      where,
      include: {
        doctor: true,
        patient: true,
        symptoms: true,
        preVisitSummary: true,
        visitNote: true,
        prescription: {
          include: {
            medications: true,
            postVisitSummary: true,
          },
        },
      },
      orderBy: [{ appointmentDate: 'desc' }, { startTime: 'asc' }],
    });
  }

  /**
   * Get single appointment with full clinical and summary relations
   */
  static async getAppointmentById(appointmentId: string, user: TokenPayload) {
    const appointment = await prisma.appointment.findUnique({
      where: { id: appointmentId },
      include: {
        doctor: {
          include: {
            workingHours: true,
          },
        },
        patient: true,
        symptoms: true,
        preVisitSummary: true,
        visitNote: true,
        prescription: {
          include: {
            medications: true,
            postVisitSummary: true,
          },
        },
        calendarEvents: true,
        notifications: true,
      },
    });

    if (!appointment) {
      throw new NotFoundError('APPOINTMENT_NOT_FOUND', 'Appointment not found.');
    }

    // RBAC validation
    if (user.role === Role.PATIENT && appointment.patientId !== user.patientProfileId) {
      throw new ForbiddenError('FORBIDDEN', 'Access denied to this appointment record.');
    }
    if (user.role === Role.DOCTOR && appointment.doctorId !== user.doctorProfileId) {
      throw new ForbiddenError('FORBIDDEN', 'Access denied to this appointment record.');
    }

    return appointment;
  }
}
