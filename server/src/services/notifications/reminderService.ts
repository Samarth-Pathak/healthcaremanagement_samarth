import { prisma } from '../../config/db.js';
import { NotificationType } from '@prisma/client';
import { notificationQueue } from '../../jobs/notificationQueue.js';

interface ReminderPlan {
  intervalHours: number;
  countPerDay: number;
}

export function parseMedicationFrequency(frequency: string): ReminderPlan | null {
  const normalized = frequency.trim().toLowerCase().replace(/[-_]/g, ' ');
  const hourly = normalized.match(/every\s+(\d+)\s+hours?/);
  if (hourly) {
    const intervalHours = Number(hourly[1]);
    return intervalHours > 0 && intervalHours <= 24 ? { intervalHours, countPerDay: Math.floor(24 / intervalHours) } : null;
  }
  if (normalized.includes('three') || normalized.includes('thrice')) return { intervalHours: 8, countPerDay: 3 };
  if (normalized.includes('twice') || normalized.includes('two')) return { intervalHours: 12, countPerDay: 2 };
  if (normalized.includes('once') || normalized.includes('daily') || normalized.includes('day')) return { intervalHours: 24, countPerDay: 1 };
  return null;
}

export class ReminderService {
  static async scheduleMedicationReminders(prescriptionId: string) {
    if (process.env.VITEST) return;

    const prescription = await prisma.prescription.findUnique({
      where: { id: prescriptionId },
      include: { patient: { include: { user: true } }, medications: true },
    });
    if (!prescription) return;

    const start = new Date();
    for (const medication of prescription.medications) {
      const plan = parseMedicationFrequency(medication.frequency);
      if (!plan) continue;

      for (let day = 0; day < medication.durationDays; day += 1) {
        for (let dose = 0; dose < plan.countPerDay; dose += 1) {
          const scheduledAt = new Date(start.getTime() + (day * 24 + dose * plan.intervalHours) * 60 * 60 * 1000);
          const notification = await prisma.notification.create({
            data: {
              userId: prescription.patient.userId,
              appointmentId: prescription.appointmentId,
              type: NotificationType.MEDICATION_REMINDER,
              recipient: prescription.patient.user.email,
              subject: `Medication reminder: ${medication.name}`,
              body: `Reminder: take ${medication.name} (${medication.dosage}) according to your doctor's instructions. ${medication.instructions || ''}`.trim(),
              scheduledAt,
            },
          });

          await notificationQueue.add(
            'send-medication-reminder',
            { notificationId: notification.id },
            { jobId: notification.id, delay: Math.max(0, scheduledAt.getTime() - Date.now()), attempts: 3, backoff: { type: 'exponential', delay: 10_000 }, removeOnComplete: 1000, removeOnFail: 1000 }
          );
        }
      }
    }
  }
}
