import { Router } from 'express';
import { authenticate, authorizeRoles } from '../middlewares/auth.middleware';
import * as subscriptionController from '../controllers/subscription.controller';

const router = Router();

router.get('/plans', authenticate, subscriptionController.getPlans);
router.get('/plans/:id', authenticate, subscriptionController.getPlanById);
router.get('/me', authenticate, subscriptionController.getMySubscriptions);
router.post('/', authenticate, subscriptionController.createSubscription);
router.post(
  '/:id/confirm-payment',
  authenticate,
  subscriptionController.confirmPayment
);
router.post('/:id/cancel', authenticate, subscriptionController.cancelSubscription);

router.patch(
  '/plans/:id',
  authenticate,
  authorizeRoles('ADMIN'),
  subscriptionController.updatePlan
);

router.get(
  '/admin/subscribers',
  authenticate,
  authorizeRoles('ADMIN'),
  subscriptionController.getAdminSubscribers
);

export default router;
