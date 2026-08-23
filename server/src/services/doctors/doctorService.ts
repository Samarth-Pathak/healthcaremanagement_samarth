import { prisma } from '../../config/db.js';
import bcrypt from 'bcryptjs';
import { AppointmentStatus, Role } from '@prisma/client';
import { NotFoundError, ConflictError, BadRequestError } from '../../utils/errors.js';
import { CreateDoctorInput, UpdateDoctorInput, AddDoctorLeaveInput } from '../../validators/doctorValidator.js';
import { NotificationService } from '../notifications/notificationService.js';
import { queueCalendarSync } from '../../jobs/calendarQueue.js';

export class DoctorService {
  /**
   * List all doctors with optional filters
   */
  static async listDoctors(query?: { specialization?: string; search?: string }) {
    const where: any = {};

    if (query?.specialization) {
      where.specialization = {
        equals: query.specialization,
        mode: 'insensitive',
      };
    }

    if (query?.search) {
      where.OR = [
        { name: { contains: query.search, mode: 'insensitive' } },
        { specialization: { contains: query.search, mode: 'insensitive' } },
        { bio: { contains: query.search, mode: 'insensitive' } },
      ];
    }

    return prisma.doctorProfile.findMany({
      where,
      include: {
        workingHours: {
          orderBy: [{ dayOfWeek: 'asc' }, { startTime: 'asc' }],
        },
        user: {
          select: {
            id: true,
            email: true,
          },
        },
      },
      orderBy: { name: 'asc' },
    });
  }

  /**
   * Retrieve single doctor details
   */
  static async getDoctorById(id: string) {
    const doctor = await prisma.doctorProfile.findUnique({
      where: { id },
      include: {
        workingHours: {
          orderBy: [{ dayOfWeek: 'asc' }, { startTime: 'asc' }],
        },
        leaveDays: {
          where: {
            leaveDate: {
              gte: new Date(),
            },
          },
          orderBy: { leaveDate: 'asc' },
        },
        user: {
          select: {
            id: true,
            email: true,
          },
        },
      },
    });

    if (!doctor) {
      throw new NotFoundError('DOCTOR_NOT_FOUND', 'Doctor profile not found.');
    }

    return doctor;
  }

  /**
   * Admin creates a doctor profile and schedule
   */
  static async createDoctor(data: CreateDoctorInput) {
    const existing = await prisma.user.findUnique({
      where: { email: data.email },
    });

    if (existing) {
      throw new ConflictError('EMAIL_EXISTS', 'A user with this email address already exists.');
    }

    const passwordHash = await bcrypt.hash(data.password, 10);

    const profileId = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          email: data.email,
          passwordHash,
          role: Role.DOCTOR,
          doctorProfile: {
            create: {
              name: data.name,
              specialization: data.specialization,
              bio: data.bio,
              slotDurationMinutes: data.slotDurationMinutes,
            },
          },
        },
        include: {
          doctorProfile: true,
        },
      });

      const doctorProfile = user.doctorProfile!;

      if (data.workingHours && data.workingHours.length > 0) {
        for (const wh of data.workingHours) {
          await tx.doctorWorkingHour.create({
            data: {
              doctorId: doctorProfile.id,
              dayOfWeek: wh.dayOfWeek,
              startTime: wh.startTime,
              endTime: wh.endTime,
            },
          });
        }
      }

      return doctorProfile.id;
    });

    return this.getDoctorById(profileId);
  }

  /**
   * Admin updates a doctor profile
   */
  static async updateDoctor(id: string, data: UpdateDoctorInput) {
    const doctor = await prisma.doctorProfile.findUnique({
      where: { id },
    });

    if (!doctor) {
      throw new NotFoundError('DOCTOR_NOT_FOUND', 'Doctor profile not found.');
    }

    await prisma.$transaction(async (tx) => {
      await tx.doctorProfile.update({
        where: { id },
        data: {
          name: data.name,
          specialization: data.specialization,
          bio: data.bio,
          slotDurationMinutes: data.slotDurationMinutes,
        },
      });

      if (data.workingHours) {
        // Replace working hours
        await tx.doctorWorkingHour.deleteMany({
          where: { doctorId: id },
        });

        for (const wh of data.workingHours) {
          await tx.doctorWorkingHour.create({
            data: {
              doctorId: id,
              dayOfWeek: wh.dayOfWeek,
              startTime: wh.startTime,
              endTime: wh.endTime,
            },
          });
        }
      }
    });

    return this.getDoctorById(id);
  }

  /**
   * Schedule a leave day for a doctor
   */
  static async addDoctorLeave(doctorId: string, data: AddDoctorLeaveInput) {
    const doctor = await prisma.doctorProfile.findUnique({
      where: { id: doctorId },
    });

    if (!doctor) {
      throw new NotFoundError('DOCTOR_NOT_FOUND', 'Doctor profile not found.');
    }

    const today = new Date();
    today.setUTCHours(0, 0, 0, 0);
    if (data.leaveDate < today) {
      throw new BadRequestError('INVALID_LEAVE_DATE', 'Leave must be scheduled for today or a future date.');
    }

    return prisma.$transaction(async (tx) => {
      let leave;
      try {
        leave = await tx.doctorLeave.create({
          data: {
            doctorId,
            leaveDate: data.leaveDate,
            reason: data.reason,
          },
        });
      } catch (error: any) {
        if (error?.code === 'P2002') {
          throw new ConflictError(
            'LEAVE_ALREADY_SCHEDULED',
            'A leave day is already recorded for this doctor on this date.'
          );
        }
        throw error;
      }

      const affectedAppointments = await tx.appointment.findMany({
        where: {
          doctorId,
          appointmentDate: data.leaveDate,
          status: { in: [AppointmentStatus.HELD, AppointmentStatus.BOOKED] },
        },
        select: { id: true },
      });

      if (affectedAppointments.length > 0) {
        await tx.appointment.updateMany({
          where: { id: { in: affectedAppointments.map(({ id }) => id) } },
          data: {
            status: AppointmentStatus.CANCELLED,
            cancellationReason: data.reason
              ? `Doctor on scheduled leave: ${data.reason}`
              : 'Doctor on scheduled leave',
            cancelledByRole: Role.ADMIN,
            holdExpiresAt: null,
            heldByPatientId: null,
          },
        });
      }

      const result = {
        leave,
        affectedAppointmentsCancelled: affectedAppointments.length,
        affectedAppointmentIds: affectedAppointments.map(({ id }) => id),
      };

      setImmediate(() => {
        for (const appointmentId of result.affectedAppointmentIds) {
          NotificationService.queueAppointmentNotice(
            appointmentId,
            'LEAVE_CANCELLATION',
            'HealthMonitor appointment cancelled due to doctor leave',
            'The appointment was cancelled because the doctor is on scheduled leave. Please choose another available appointment time.'
          ).catch((err) => console.warn('Leave cancellation notification failed:', err.message));
          queueCalendarSync(appointmentId, 'DELETE').catch((err) => {
            console.warn('Leave calendar cleanup enqueue failed:', err.message);
          });
        }
      });

      return result;
    });
  }

  /**
   * Remove a scheduled leave day
   */
  static async removeDoctorLeave(doctorId: string, leaveId: string) {
    const leave = await prisma.doctorLeave.findFirst({
      where: {
        id: leaveId,
        doctorId,
      },
    });

    if (!leave) {
      throw new NotFoundError('LEAVE_NOT_FOUND', 'Leave record not found for this doctor.');
    }

    await prisma.doctorLeave.delete({
      where: { id: leaveId },
    });

    return { message: 'Leave record removed successfully.' };
  }

  /**
   * Get all leave days for a doctor
   */
  static async listDoctorLeaves(doctorId: string) {
    return prisma.doctorLeave.findMany({
      where: { doctorId },
      orderBy: { leaveDate: 'asc' },
    });
  }
}
