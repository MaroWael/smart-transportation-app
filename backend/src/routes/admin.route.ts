// ---------------------------------------------------------------
// Smart Transportation — Admin Control Routes (O12)
// ---------------------------------------------------------------

import { Router } from 'express';
import { authenticate, authorizeRoles } from '../middlewares/auth.middleware';
import {
  getAdminStatsHandler,
  listFareRulesHandler,
  listRecentBookingsHandler,
  listUsersHandler,
  revokeTicketHandler,
  updateFareRuleHandler,
  updateUserRoleHandler,
  updateUserStatusHandler,
} from '../controllers/admin.controller';

const router = Router();

router.use(authenticate, authorizeRoles('ADMIN'));

router.get('/stats', getAdminStatsHandler);
router.get('/users', listUsersHandler);
router.patch('/users/:id/role', updateUserRoleHandler);
router.patch('/users/:id/status', updateUserStatusHandler);
router.get('/fare-rules', listFareRulesHandler);
router.patch('/fare-rules/:id', updateFareRuleHandler);
router.get('/bookings', listRecentBookingsHandler);
router.patch('/tickets/:id/revoke', revokeTicketHandler);

export default router;
