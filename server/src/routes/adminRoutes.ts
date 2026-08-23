import { Router } from 'express';
import { AdminController } from '../controllers/adminController.js';
import { authenticate, requireRole } from '../middleware/authMiddleware.js';
import { Role } from '@prisma/client';

export const adminRouter = Router();

// Protect all admin routes with authentication and ADMIN role requirement
adminRouter.use(authenticate, requireRole(Role.ADMIN));

adminRouter.get('/stats', AdminController.getStats);
adminRouter.post('/doctors', AdminController.createDoctor);
adminRouter.patch('/doctors/:id', AdminController.updateDoctor);
adminRouter.post('/doctors/:id/leave', AdminController.addDoctorLeave);
adminRouter.delete('/doctors/:id/leave/:leaveId', AdminController.removeDoctorLeave);
adminRouter.get('/doctors/:id/leaves', AdminController.listDoctorLeaves);
adminRouter.get('/notifications/failed', AdminController.listFailedNotifications);
adminRouter.post('/notifications/:id/retry', AdminController.retryNotification);
