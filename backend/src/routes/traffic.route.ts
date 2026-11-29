// ---------------------------------------------------------------
// Smart Transportation — Traffic Congestion Routes (O10)
// ---------------------------------------------------------------

import { Router } from 'express';
import { authenticate, authorizeRoles } from '../middlewares/auth.middleware';
import {
  getTrafficHandler,
  overrideTrafficHandler,
  simulateTrafficHandler,
} from '../controllers/traffic.controller';

const router = Router();

router.use(authenticate);

router.get('/', getTrafficHandler);
router.post('/simulate', simulateTrafficHandler);
router.patch('/:id', authorizeRoles('ADMIN'), overrideTrafficHandler);

export default router;
