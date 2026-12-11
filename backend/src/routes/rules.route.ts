// ---------------------------------------------------------------
// Smart Transportation — Official Egyptian Transit Rules Routes
// ---------------------------------------------------------------

import { Router } from 'express';
import { authenticate, authorizeRoles } from '../middlewares/auth.middleware';
import {
  createRuleHandler,
  deleteRuleHandler,
  listRulesHandler,
  updateRuleHandler,
} from '../controllers/rules.controller';

const router = Router();

router.use(authenticate);

// All authenticated users can read active Egyptian Metro & BRT rules
router.get('/', listRulesHandler);

// Only ADMIN can create, edit, or delete rules at any time
router.post('/', authorizeRoles('ADMIN'), createRuleHandler);
router.patch('/:id', authorizeRoles('ADMIN'), updateRuleHandler);
router.delete('/:id', authorizeRoles('ADMIN'), deleteRuleHandler);

export default router;
