import { Response, NextFunction } from 'express';
import { AuthRequest } from '../middleware/authMiddleware.js';
import { VisitService } from '../services/visits/visitService.js';
import { completeConsultationSchema } from '../validators/visitValidator.js';
import { AppointmentService } from '../services/appointments/appointmentService.js';
import { UnauthorizedError } from '../utils/errors.js';

export class VisitController {
  /**
   * Trigger (or re-trigger) pre-visit AI summary for an appointment
   */
  static async triggerPreVisitAI(req: AuthRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) throw new UnauthorizedError();
      const id = req.params['id'] as string;
      await VisitService.processPreVisitAI(id);
      const appt = await AppointmentService.getAppointmentById(id, req.user);
      res.status(200).json({ success: true, data: { preVisitSummary: appt.preVisitSummary } });
    } catch (err) {
      next(err);
    }
  }

  /**
   * Complete consultation: save clinical notes + prescription, generate post-visit AI summary
   */
  static async completeConsultation(req: AuthRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) throw new UnauthorizedError();
      const id = req.params['id'] as string;
      const validated = completeConsultationSchema.parse(req.body);
      const appointment = await VisitService.completeConsultation(id, validated, req.user);
      res.status(200).json({ success: true, data: { appointment } });
    } catch (err) {
      next(err);
    }
  }

  /**
   * Get pre-visit summary for an appointment
   */
  static async getPreVisitSummary(req: AuthRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) throw new UnauthorizedError();
      const appt = await AppointmentService.getAppointmentById(req.params['id'] as string, req.user);
      res.status(200).json({ success: true, data: { preVisitSummary: appt.preVisitSummary, symptoms: appt.symptoms } });
    } catch (err) {
      next(err);
    }
  }

  /**
   * Get post-visit summary for an appointment
   */
  static async getPostVisitSummary(req: AuthRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) throw new UnauthorizedError();
      const appt = await AppointmentService.getAppointmentById(req.params['id'] as string, req.user);
      res.status(200).json({
        success: true,
        data: {
          visitNote: appt.visitNote,
          prescription: appt.prescription,
        },
      });
    } catch (err) {
      next(err);
    }
  }

  static async retryPostVisitAI(req: AuthRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      await VisitService.retryPostVisitAI(req.params['id'] as string);
      res.status(202).json({
        success: true,
        data: { status: 'PENDING', message: 'Post-visit summary generation has been queued.' },
      });
    } catch (err) {
      next(err);
    }
  }
}
