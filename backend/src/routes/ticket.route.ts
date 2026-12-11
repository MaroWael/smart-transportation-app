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
// - Gate ticket scanning is strictly METRO_STAFF, BRT_STAFF (or legacy STATION_EMPLOYEE)
// - Validation audit logs are readable by Staff roles and ADMIN
router.post(
  '/validate',
  authorizeRoles('METRO_STAFF', 'BRT_STAFF', 'STATION_EMPLOYEE'),
  validateTicketHandler
);
router.get(
  '/validations',
  authorizeRoles('METRO_STAFF', 'BRT_STAFF', 'STATION_EMPLOYEE', 'ADMIN'),
  getValidationsHandler
);

export default router;
