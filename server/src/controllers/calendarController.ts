import { Response, NextFunction } from 'express';
import { AuthRequest } from '../middleware/authMiddleware.js';
import { UnauthorizedError } from '../utils/errors.js';
import { CalendarService } from '../services/calendar/calendarService.js';

export class CalendarController {
  static async status(req: AuthRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) throw new UnauthorizedError();
      const status = await CalendarService.getStatus(req.user.userId);
      res.status(200).json({ success: true, data: status });
    } catch (error) {
      next(error);
    }
  }

  static connect(req: AuthRequest, res: Response, next: NextFunction): void {
    try {
      if (!req.user) throw new UnauthorizedError();
      res.redirect(CalendarService.getAuthorizationUrl(req.user.userId));
    } catch (error) {
      next(error);
    }
  }

  static async callback(req: AuthRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const code = req.query.code as string;
      const state = req.query.state as string;
      if (!code || !state) {
        res.status(400).json({ success: false, error: { code: 'CALENDAR_AUTH_FAILED', message: 'Google authorization was incomplete.' } });
        return;
      }
      await CalendarService.completeAuthorization(code, state);
      res.redirect(`${process.env.CLIENT_URL || 'http://localhost:5173'}/?calendar=connected`);
    } catch (error) {
      next(error);
    }
  }

  static async disconnect(req: AuthRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) throw new UnauthorizedError();
      await CalendarService.disconnect(req.user.userId);
      res.status(200).json({ success: true, data: { message: 'Google Calendar disconnected.' } });
    } catch (error) {
      next(error);
    }
  }
}
