import { Request, Response, NextFunction } from 'express';
import { DoctorService } from '../services/doctors/doctorService.js';
import { prisma } from '../config/db.js';

export class DoctorController {
  static async listDoctors(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const specialization = req.query.specialization as string | undefined;
      const search = req.query.search as string | undefined;

      const doctors = await DoctorService.listDoctors({ specialization, search });

      res.status(200).json({
        success: true,
        data: {
          doctors,
        },
      });
    } catch (err) {
      next(err);
    }
  }

  static async getDoctorById(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const id = req.params['id'] as string;
      const doctor = await DoctorService.getDoctorById(id);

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

  static async getSpecializations(_req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const distinctSpecs = await prisma.doctorProfile.findMany({
        select: { specialization: true },
        distinct: ['specialization'],
        orderBy: { specialization: 'asc' },
      });

      const specializations = distinctSpecs.map((s) => s.specialization);

      res.status(200).json({
        success: true,
        data: {
          specializations,
        },
      });
    } catch (err) {
      next(err);
    }
  }
}
