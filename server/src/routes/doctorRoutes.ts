import { Router } from 'express';
import { DoctorController } from '../controllers/doctorController.js';
import { SlotController } from '../controllers/slotController.js';

export const doctorRouter = Router();

doctorRouter.get('/specializations', DoctorController.getSpecializations);
doctorRouter.get('/', DoctorController.listDoctors);
doctorRouter.get('/:id/availability', SlotController.getDoctorAvailability);
doctorRouter.get('/:id', DoctorController.getDoctorById);
