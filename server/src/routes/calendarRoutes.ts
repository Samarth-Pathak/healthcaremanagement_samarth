import { Router } from 'express';
import { CalendarController } from '../controllers/calendarController.js';
import { authenticate } from '../middleware/authMiddleware.js';

export const calendarRouter = Router();

calendarRouter.get('/connect', authenticate, CalendarController.connect);
calendarRouter.get('/status', authenticate, CalendarController.status);
calendarRouter.get('/callback', CalendarController.callback);
calendarRouter.delete('/disconnect', authenticate, CalendarController.disconnect);
