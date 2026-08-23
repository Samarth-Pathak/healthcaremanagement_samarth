import { Request, Response, NextFunction } from 'express';
import { SlotEngine } from '../services/slots/slotEngine.js';
import { AuthRequest } from '../middleware/authMiddleware.js';

export class SlotController {
  static async getDoctorAvailability(req: AuthRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const id = req.params['id'] as string;
      const date = req.query.date as string;

      if (!date) {
        res.status(400).json({
          success: false,
          error: {
            code: 'DATE_REQUIRED',
            message: 'Query parameter ?date=YYYY-MM-DD is required.',
          },
        });
        return;
      }

      const currentPatientId = req.user?.patientProfileId;
      const availability = await SlotEngine.getDoctorAvailability(id, date, currentPatientId);

      res.status(200).json({
        success: true,
        data: availability,
      });
    } catch (err) {
      next(err);
    }
  }
}
