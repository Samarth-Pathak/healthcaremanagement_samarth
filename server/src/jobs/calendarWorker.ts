import { Worker } from 'bullmq';
import { env } from '../config/env.js';
import { CalendarService } from '../services/calendar/calendarService.js';

const worker = new Worker(
  'healthmonitor-calendar',
  async (job) => {
    await CalendarService.syncAppointment(job.data.appointmentId, job.data.action);
  },
  { connection: { url: env.REDIS_URL }, concurrency: 5 }
);

worker.on('completed', (job) => console.info(`Calendar job ${job.id} completed.`));
worker.on('failed', (job, error) => console.error(`Calendar job ${job?.id ?? 'unknown'} failed: ${error.message}`));
console.info('HealthMonitor calendar worker started.');
