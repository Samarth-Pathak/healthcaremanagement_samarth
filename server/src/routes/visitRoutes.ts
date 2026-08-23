import { Router } from 'express';
import { VisitController } from '../controllers/visitController.js';
import { authenticate, authorize } from '../middleware/authMiddleware.js';
import { Role } from '@prisma/client';

const router = Router();

// All visit routes require authentication
router.use(authenticate);

// Pre-visit AI trigger (doctor or admin)
router.post(
  '/appointments/:id/pre-visit-ai',
  authorize([Role.DOCTOR, Role.ADMIN]),
  VisitController.triggerPreVisitAI
);

// Get pre-visit summary (doctor, admin, or the appointment's patient)
router.get('/appointments/:id/pre-visit', VisitController.getPreVisitSummary);

// Complete consultation (doctor only)
router.post(
  '/appointments/:id/complete',
  authorize([Role.DOCTOR]),
  VisitController.completeConsultation
);

router.post(
  '/appointments/:id/post-visit-ai',
  authorize([Role.DOCTOR, Role.ADMIN]),
  VisitController.retryPostVisitAI
);

// Get post-visit summary (any authenticated user owning or viewing the appointment)
router.get('/appointments/:id/post-visit', VisitController.getPostVisitSummary);

export default router;
