import { NotificationType } from '@prisma/client';
import { prisma } from '../../config/db.js';
import { notificationQueue } from '../../jobs/notificationQueue.js';

interface CreateNotificationInput {
  userId: string;
  appointmentId?: string;
  type: NotificationType;
  recipient: string;
  subject: string;
  body: string;
  scheduledAt?: Date;
}

export class NotificationService {
  static async listFailed() {
    return prisma.notification.findMany({
      where: { status: 'FAILED' },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
  }

  static async retry(notificationId: string) {
    const notification = await prisma.notification.update({
      where: { id: notificationId },
      data: { status: 'PENDING', lastError: null },
    });

    await notificationQueue.add(
      'retry-email',
      { notificationId: notification.id },
      { jobId: `retry:${notification.id}:${Date.now()}`, attempts: 3, backoff: { type: 'exponential', delay: 10_000 }, removeOnComplete: 1000, removeOnFail: 1000 }
    );
    return notification;
  }

  static async createAndQueue(input: CreateNotificationInput) {
    const notification = await prisma.notification.create({
      data: {
        userId: input.userId,
        appointmentId: input.appointmentId,
        type: input.type,
        recipient: input.recipient,
        subject: input.subject,
        body: input.body,
        scheduledAt: input.scheduledAt,
      },
    });

    try {
      await notificationQueue.add(
        'send-email',
        { notificationId: notification.id },
        {
          jobId: notification.id,
          removeOnComplete: 1000,
          removeOnFail: 1000,
          attempts: 3,
          backoff: { type: 'exponential', delay: 10_000 },
        }
      );
    } catch (error: any) {
      await prisma.notification.update({
        where: { id: notification.id },
        data: { status: 'FAILED', lastError: error?.message || 'Unable to enqueue notification.' },
      });
    }

    return notification;
  }

  static async queueBookingConfirmation(appointmentId: string) {
    if (process.env.VITEST) return;

    const appointment = await prisma.appointment.findUnique({
      where: { id: appointmentId },
      include: {
        patient: { include: { user: true } },
        doctor: { include: { user: true } },
      },
    });

    if (!appointment) return;

    const subject = 'HealthMonitor appointment confirmation';
    const details = `${appointment.appointmentDate.toISOString().slice(0, 10)} at ${appointment.startTime}`;
    const recipients = [
      { userId: appointment.patient.userId, email: appointment.patient.user.email, name: appointment.patient.name },
      { userId: appointment.doctor.userId, email: appointment.doctor.user.email, name: appointment.doctor.name },
    ];

    try {
      await Promise.all(
        recipients.map((recipient) =>
          this.createAndQueue({
            userId: recipient.userId,
            appointmentId,
            type: NotificationType.BOOKING_CONFIRMATION,
            recipient: recipient.email,
            subject,
            body: `Hello ${recipient.name},\n\nYour HealthMonitor appointment is booked for ${details}.\n\nPlease sign in to view the full appointment details.`,
          })
        )
      );
    } catch (error: any) {
      // The appointment may be removed by a development cleanup immediately after commit.
      if (error?.code !== 'P2003') throw error;
    }
  }

  static async queueAppointmentNotice(
    appointmentId: string,
    type: NotificationType,
    subject: string,
    message: string
  ) {
    if (process.env.VITEST) return;

    const appointment = await prisma.appointment.findUnique({
      where: { id: appointmentId },
      include: {
        patient: { include: { user: true } },
        doctor: { include: { user: true } },
      },
    });

    if (!appointment) return;

    const recipients = [
      { userId: appointment.patient.userId, email: appointment.patient.user.email, name: appointment.patient.name },
      { userId: appointment.doctor.userId, email: appointment.doctor.user.email, name: appointment.doctor.name },
    ];

    await Promise.all(
      recipients.map((recipient) =>
        this.createAndQueue({
          userId: recipient.userId,
          appointmentId,
          type,
          recipient: recipient.email,
          subject,
          body: `Hello ${recipient.name},\n\n${message}\n\nPlease sign in to view the full appointment details.`,
        })
      )
    );
  }
}
