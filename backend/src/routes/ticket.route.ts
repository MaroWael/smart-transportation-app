// ---------------------------------------------------------------
// Smart Transportation — Ticket Validation Routes (Staff / Admin)
// ---------------------------------------------------------------

import { Router } from 'express';
import { authenticate, authorizeRoles } from '../middlewares/auth.middleware';
import {
  getValidationsHandler,
  validateTicketHandler,
} from '../controllers/ticket.controller';

const router = Router();

router.use(authenticate);

// Strict RBAC Separation of Duties:
// - Gate ticket scanning is strictly STATION_EMPLOYEE only
// - Validation audit logs are readable by STATION_EMPLOYEE and ADMIN
router.post('/validate', authorizeRoles('STATION_EMPLOYEE'), validateTicketHandler);
router.get(
  '/validations',
  authorizeRoles('STATION_EMPLOYEE', 'ADMIN'),
  getValidationsHandler
);

export default router;
