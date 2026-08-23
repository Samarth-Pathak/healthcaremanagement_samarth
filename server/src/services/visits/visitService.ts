import { prisma } from '../../config/db.js';
import { AppointmentStatus, Role, UrgencyLevel } from '@prisma/client';
import { NotFoundError, ForbiddenError, BadRequestError } from '../../utils/errors.js';
import { AIService } from '../ai/aiService.js';
import { CompleteConsultationInput } from '../../validators/visitValidator.js';
import { TokenPayload } from '../auth/authService.js';
import { ReminderService } from '../notifications/reminderService.js';

export class VisitService {
  static async processPostVisitAI(
    prescriptionId: string,
    clinicalNotes: string,
    medications: CompleteConsultationInput['medications']
  ) {
    const aiResult = await AIService.generatePostVisitSummary(clinicalNotes, medications);

    if (aiResult.status === 'COMPLETED' && aiResult.data) {
      return prisma.postVisitSummary.update({
        where: { prescriptionId },
        data: {
          summary: aiResult.data.summary,
          medicationSchedule: aiResult.data.medicationSchedule as any,
          followUpSteps: aiResult.data.followUpSteps as any,
          status: 'COMPLETED',
          errorMessage: null,
        },
      });
    }

    return prisma.postVisitSummary.update({
      where: { prescriptionId },
      data: {
        status: 'FAILED',
        errorMessage: aiResult.errorMessage,
      },
    });
  }

  static async retryPostVisitAI(appointmentId: string) {
    const appointment = await prisma.appointment.findUnique({
      where: { id: appointmentId },
      include: { visitNote: true, prescription: { include: { medications: true } } },
    });

    if (!appointment?.visitNote || !appointment.prescription) {
      throw new BadRequestError(
        'POST_VISIT_DATA_MISSING',
        'Clinical notes and a prescription are required before generating a post-visit summary.'
      );
    }

    await prisma.postVisitSummary.upsert({
      where: { prescriptionId: appointment.prescription.id },
      update: { status: 'PENDING', errorMessage: null },
      create: { prescriptionId: appointment.prescription.id, status: 'PENDING' },
    });

    setImmediate(() => {
      this.processPostVisitAI(
        appointment.prescription!.id,
        appointment.visitNote!.clinicalNotes,
        appointment.prescription!.medications.map((medication) => ({
          name: medication.name,
          dosage: medication.dosage,
          frequency: medication.frequency,
          durationDays: medication.durationDays,
          instructions: medication.instructions ?? undefined,
        }))
      ).catch((err) => {
        console.warn('Asynchronous post-visit AI retry failed:', err.message);
      });
    });
  }

  /**
   * Generates or refreshes pre-visit AI insights for an appointment
   */
  static async processPreVisitAI(appointmentId: string) {
    const appointment = await prisma.appointment.findUnique({
      where: { id: appointmentId },
      include: { symptoms: true, preVisitSummary: true },
    });

    if (!appointment || !appointment.symptoms) {
      return;
    }

    const aiResult = await AIService.generatePreVisitSummary(appointment.symptoms.symptoms);

    let urgencyEnum: UrgencyLevel | undefined;
    if (aiResult.data?.urgency) {
      urgencyEnum = aiResult.data.urgency.toUpperCase() as UrgencyLevel;
    }

    await prisma.preVisitSummary.upsert({
      where: { appointmentId },
      update: {
        urgency: urgencyEnum,
        chiefComplaint: aiResult.data?.chiefComplaint,
        suggestedQuestions: aiResult.data?.suggestedQuestions as any,
        status: aiResult.status,
        errorMessage: aiResult.errorMessage,
        model: 'gpt-4o-mini',
      },
      create: {
        appointmentId,
        urgency: urgencyEnum,
        chiefComplaint: aiResult.data?.chiefComplaint,
        suggestedQuestions: aiResult.data?.suggestedQuestions as any,
        status: aiResult.status,
        errorMessage: aiResult.errorMessage,
        model: 'gpt-4o-mini',
      },
    });
  }

  /**
   * Complete consultation: saves doctor clinical notes, prescriptions, and generates post-visit summary
   */
  static async completeConsultation(
    appointmentId: string,
    data: CompleteConsultationInput,
    user: TokenPayload
  ) {
    const appointment = await prisma.appointment.findUnique({
      where: { id: appointmentId },
      include: { doctor: true, patient: true },
    });

    if (!appointment) {
      throw new NotFoundError('APPOINTMENT_NOT_FOUND', 'Appointment not found.');
    }

    if (user.role === Role.DOCTOR && appointment.doctorId !== user.doctorProfileId) {
      throw new ForbiddenError('FORBIDDEN', 'You cannot complete another physician’s consultation.');
    }

    if (appointment.status === AppointmentStatus.CANCELLED) {
      throw new BadRequestError('INVALID_STATE', 'Cannot complete a cancelled appointment.');
    }

    // 1. Transactionally record authoritative notes and prescriptions
    const result = await prisma.$transaction(async (tx) => {
      // Update appointment status to COMPLETED
      await tx.appointment.update({
        where: { id: appointmentId },
        data: { status: AppointmentStatus.COMPLETED },
      });

      // Save Authoritative Visit Note
      await tx.visitNote.upsert({
        where: { appointmentId },
        update: { clinicalNotes: data.clinicalNotes },
        create: {
          appointmentId,
          clinicalNotes: data.clinicalNotes,
        },
      });

      // Save Prescription & Medications
      const prescription = await tx.prescription.upsert({
        where: { appointmentId },
        update: {
          notes: data.prescriptionNotes,
        },
        create: {
          appointmentId,
          doctorId: appointment.doctorId,
          patientId: appointment.patientId,
          notes: data.prescriptionNotes,
        },
      });

      // Replace existing medications if any
      await tx.medication.deleteMany({
        where: { prescriptionId: prescription.id },
      });

      if (data.medications && data.medications.length > 0) {
        for (const med of data.medications) {
          await tx.medication.create({
            data: {
              prescriptionId: prescription.id,
              name: med.name,
              dosage: med.dosage,
              frequency: med.frequency,
              durationDays: med.durationDays,
              instructions: med.instructions,
            },
          });
        }
      }

      return prescription;
    });

    // Persist the pending state before starting an external AI call.
    await prisma.postVisitSummary.upsert({
      where: { prescriptionId: result.id },
      update: { status: 'PENDING', errorMessage: null },
      create: { prescriptionId: result.id, status: 'PENDING' },
    });

    setImmediate(() => {
      this.processPostVisitAI(result.id, data.clinicalNotes, data.medications).catch((err) => {
        console.warn('Asynchronous post-visit AI generation failed:', err.message);
      });
      ReminderService.scheduleMedicationReminders(result.id).catch((err) => {
        console.warn('Asynchronous medication reminder scheduling failed:', err.message);
      });
    });

    return prisma.appointment.findUnique({
      where: { id: appointmentId },
      include: {
        patient: true,
        doctor: true,
        visitNote: true,
        prescription: {
          include: {
            medications: true,
            postVisitSummary: true,
          },
        },
      },
    });
  }
}
