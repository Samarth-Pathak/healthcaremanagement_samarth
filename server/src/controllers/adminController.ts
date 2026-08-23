import { Request, Response, NextFunction } from 'express';
import { DoctorService } from '../services/doctors/doctorService.js';
import { createDoctorSchema, updateDoctorSchema, addDoctorLeaveSchema } from '../validators/doctorValidator.js';
import { prisma } from '../config/db.js';
import { NotificationService } from '../services/notifications/notificationService.js';

export class AdminController {
  static async createDoctor(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const validated = createDoctorSchema.parse(req.body);
      const doctor = await DoctorService.createDoctor(validated);

      res.status(201).json({
        success: true,
        data: {
          doctor,
        },
      });
    } catch (err) {
      next(err);
    }
  }

  static async updateDoctor(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const id = req.params['id'] as string;
      const validated = updateDoctorSchema.parse(req.body);
      const doctor = await DoctorService.updateDoctor(id, validated);

      res.status(200).json({
        success: true,
        data: {
          doctor,
        },
      });
    } catch (err) {
      next(err);
    }
  }

  static async addDoctorLeave(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const id = req.params['id'] as string;
      const validated = addDoctorLeaveSchema.parse(req.body);
      const leave = await DoctorService.addDoctorLeave(id, validated);

      res.status(201).json({
        success: true,
        data: {
          ...leave,
        },
      });
    } catch (err) {
      next(err);
    }
  }

  static async removeDoctorLeave(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const id = req.params['id'] as string;
      const leaveId = req.params['leaveId'] as string;
      const result = await DoctorService.removeDoctorLeave(id, leaveId);

      res.status(200).json({
        success: true,
        data: result,
      });
    } catch (err) {
      next(err);
    }
  }

  static async listDoctorLeaves(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const id = req.params['id'] as string;
      const leaves = await DoctorService.listDoctorLeaves(id);

      res.status(200).json({
        success: true,
        data: {
          leaves,
        },
      });
    } catch (err) {
      next(err);
    }
  }

  static async getStats(_req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const [doctorsCount, patientsCount, appointmentsCount] = await Promise.all([
        prisma.doctorProfile.count(),
        prisma.patientProfile.count(),
        prisma.appointment.count(),
      ]);

      res.status(200).json({
        success: true,
        data: {
          totalDoctors: doctorsCount,
          totalPatients: patientsCount,
          totalAppointments: appointmentsCount,
        },
      });
    } catch (err) {
      next(err);
    }
  }

  static async listFailedNotifications(_req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const notifications = await NotificationService.listFailed();
      res.status(200).json({ success: true, data: { notifications } });
    } catch (error) {
      next(error);
    }
  }

  static async retryNotification(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const notification = await NotificationService.retry(req.params['id'] as string);
      res.status(202).json({ success: true, data: { notification } });
    } catch (error) {
      next(error);
    }
  }
}
