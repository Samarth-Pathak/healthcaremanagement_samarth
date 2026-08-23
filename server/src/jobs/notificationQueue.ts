import { Queue } from 'bullmq';
import { env } from '../config/env.js';

export const notificationQueue = new Queue('healthmonitor-notifications', {
  connection: { url: env.REDIS_URL },
});
