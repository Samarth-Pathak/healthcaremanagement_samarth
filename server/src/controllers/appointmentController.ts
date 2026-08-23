import { Response, NextFunction } from 'express';
import { AppointmentService } from '../services/appointments/appointmentService.js';
import {
  holdSlotSchema,
  bookAppointmentSchema,
  cancelAppointmentSchema,
  rescheduleAppointmentSchema,
} from '../validators/appointmentValidator.js';
import { AuthRequest } from '../middleware/authMiddleware.js';
import { Role } from '@prisma/client';
import { BadRequestError, UnauthorizedError } from '../utils/errors.js';

export class AppointmentController {
  static async holdSlot(req: AuthRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user || !req.user.patientProfileId) {
        throw new UnauthorizedError('PATIENT_PROFILE_REQUIRED', 'Only registered patients can hold a slot.');
      }

      const validated = holdSlotSchema.parse(req.body);
      const hold = await AppointmentService.holdSlot(validated, req.user.patientProfileId);

      res.status(200).json({
        success: true,
        data: hold,
      });
    } catch (err) {
      next(err);
    }
  }

  static async bookAppointment(req: AuthRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user || !req.user.patientProfileId) {
        throw new UnauthorizedError('PATIENT_PROFILE_REQUIRED', 'Only registered patients can book an appointment.');
      }

      const validated = bookAppointmentSchema.parse(req.body);
      const appointmentId = await AppointmentService.bookAppointment(
        validated,
        req.user.patientProfileId
      );

      const appointment = await AppointmentService.getAppointmentById(appointmentId, req.user);

      res.status(201).json({
        success: true,
        data: {
          appointment,
        },
      });
    } catch (err) {
      next(err);
    }
  }

  static async listAppointments(req: AuthRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) {
        throw new UnauthorizedError('AUTH_REQUIRED', 'Authentication required.');
      }

      const { status, startDate, endDate } = req.query;
      const appointments = await AppointmentService.listAppointments(req.user, {
        status: status as any,
        startDate: startDate as string,
        endDate: endDate as string,
      });

      res.status(200).json({
        success: true,
        data: {
          appointments,
        },
      });
    } catch (err) {
      next(err);
    }
  }

  static async getAppointmentById(req: AuthRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) {
        throw new UnauthorizedError('AUTH_REQUIRED', 'Authentication required.');
      }

      const id = req.params['id'] as string;
      const appointment = await AppointmentService.getAppointmentById(id, req.user);

      res.status(200).json({
        success: true,
        data: {
          appointment,
        },
      });
    } catch (err) {
      next(err);
    }
  }

  static async cancelAppointment(req: AuthRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) {
        throw new UnauthorizedError('AUTH_REQUIRED', 'Authentication required.');
      }

      const id = req.params['id'] as string;
      const validated = cancelAppointmentSchema.parse(req.body);
      const cancelled = await AppointmentService.cancelAppointment(id, validated, req.user);

      res.status(200).json({
        success: true,
        data: {
          appointment: cancelled,
        },
      });
    } catch (err) {
      next(err);
    }
  }

  static async rescheduleAppointment(req: AuthRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) {
        throw new UnauthorizedError('AUTH_REQUIRED', 'Authentication required.');
      }

      const id = req.params['id'] as string;
      const validated = rescheduleAppointmentSchema.parse(req.body);
      const rescheduled = await AppointmentService.rescheduleAppointment(id, validated, req.user);

      res.status(200).json({
        success: true,
        data: {
          appointment: rescheduled,
        },
      });
    } catch (err) {
      next(err);
    }
  }
}
