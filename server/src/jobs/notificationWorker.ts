import { Worker } from 'bullmq';
import { env } from '../config/env.js';
import { prisma } from '../config/db.js';
import { sendEmail } from '../services/notifications/emailService.js';

const worker = new Worker(
  'healthmonitor-notifications',
  async (job) => {
    const notification = await prisma.notification.findUnique({
      where: { id: job.data.notificationId },
    });

    if (!notification || notification.status === 'SENT') return;

    const attempt = notification.attempts + 1;
    await prisma.notification.update({
      where: { id: notification.id },
      data: { attempts: attempt },
    });

    try {
      await sendEmail({
        to: notification.recipient,
        subject: notification.subject,
        text: notification.body,
      });
      await prisma.notification.update({
        where: { id: notification.id },
        data: { status: 'SENT', sentAt: new Date(), lastError: null },
      });
    } catch (error: any) {
      await prisma.notification.update({
        where: { id: notification.id },
        data: { lastError: error?.message || 'Email delivery failed.' },
      });
      throw error;
    }
  },
  { connection: { url: env.REDIS_URL }, concurrency: 5 }
);

worker.on('completed', (job) => {
  console.info(`Notification job ${job.id} completed.`);
});

worker.on('failed', (job, error) => {
  console.error(`Notification job ${job?.id ?? 'unknown'} failed: ${error.message}`);
  if (job && job.attemptsMade >= (job.opts.attempts ?? 1)) {
    prisma.notification.update({
      where: { id: job.data.notificationId },
      data: { status: 'FAILED', lastError: error.message },
    }).catch((updateError) => console.error('Unable to mark notification failed:', updateError.message));
  }
});

console.info('HealthMonitor notification worker started.');
