import { Router } from 'express';
import { AppointmentController } from '../controllers/appointmentController.js';
import { authenticate, requireRole } from '../middleware/authMiddleware.js';
import { Role } from '@prisma/client';

export const appointmentRouter = Router();

// All appointment routes require authentication
appointmentRouter.use(authenticate);

appointmentRouter.post('/hold', requireRole(Role.PATIENT), AppointmentController.holdSlot);
appointmentRouter.post('/', requireRole(Role.PATIENT), AppointmentController.bookAppointment);
appointmentRouter.get('/', AppointmentController.listAppointments);
appointmentRouter.get('/:id', AppointmentController.getAppointmentById);
appointmentRouter.post('/:id/cancel', AppointmentController.cancelAppointment);
appointmentRouter.post('/:id/reschedule', AppointmentController.rescheduleAppointment);
