import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { env } from './config/env.js';
import { errorHandler } from './middleware/errorHandler.js';
import { authRouter } from './routes/authRoutes.js';
import { doctorRouter } from './routes/doctorRoutes.js';
import { adminRouter } from './routes/adminRoutes.js';
import { appointmentRouter } from './routes/appointmentRoutes.js';
import visitRouter from './routes/visitRoutes.js';
import { calendarRouter } from './routes/calendarRoutes.js';
import { prisma } from './config/db.js';
import { Redis } from 'ioredis';

const healthRedis = new Redis(env.REDIS_URL, { lazyConnect: true, maxRetriesPerRequest: 1 });

export const app = express();

// Security and parser middleware
app.use(
  cors({
    origin: env.CLIENT_URL,
    credentials: true,
  })
);
app.use(express.json());
app.use(cookieParser(env.COOKIE_SECRET));

// Health check endpoint
app.get('/api/health', async (_req, res) => {
  let database = 'healthy';
  let redis = 'healthy';
  try {
    await prisma.$queryRaw`SELECT 1`;
  } catch {
    database = 'unhealthy';
  }
  try {
    if (healthRedis.status === 'wait') await healthRedis.connect();
    await healthRedis.ping();
  } catch {
    redis = 'unhealthy';
  }
  const healthy = database === 'healthy' && redis === 'healthy';
  res.status(healthy ? 200 : 503).json({
    success: healthy,
    data: {
      status: healthy ? 'healthy' : 'degraded',
      dependencies: { database, redis },
      timestamp: new Date().toISOString(),
      environment: env.NODE_ENV,
      version: '1.0.0',
    },
  });
});

// Mount Routes
app.use('/api/auth', authRouter);
app.use('/api/doctors', doctorRouter);
app.use('/api/admin', adminRouter);
app.use('/api/appointments', appointmentRouter);
app.use('/api', visitRouter);
app.use('/api/calendar', calendarRouter);

// Centralized error handling
app.use(errorHandler);
