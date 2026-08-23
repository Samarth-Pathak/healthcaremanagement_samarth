import { Queue } from 'bullmq';
import { env } from '../config/env.js';

export const calendarQueue = new Queue('healthmonitor-calendar', {
  connection: { url: env.REDIS_URL },
});

export async function queueCalendarSync(
  appointmentId: string,
  action: 'CREATE' | 'UPDATE' | 'DELETE'
) {
  if (process.env.VITEST) return;
  await calendarQueue.add(
    `calendar-${action.toLowerCase()}`,
    { appointmentId, action },
    { jobId: `${action}:${appointmentId}`, attempts: 3, backoff: { type: 'exponential', delay: 10_000 }, removeOnComplete: 1000, removeOnFail: 1000 }
  );
}
