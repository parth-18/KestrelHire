import { Router } from 'express';
import { GovernmentIdController } from './controllers/governmentIdController';
import { authMiddleware } from '../auth/middleware/auth';
import { tenantScope } from '../auth/middleware/tenant';
import { asyncHandler } from '../../middleware/errorHandler';

const router = Router();

// All government ID routes require authentication and tenant scoping
router.use(authMiddleware);
router.use(tenantScope);

// Record government ID (only at Offer stage, Admin or owning Recruiter)
router.post('/:applicationId/government-id', asyncHandler(GovernmentIdController.recordGovernmentId.bind(GovernmentIdController)));

// Get government ID (masked, Admin or owning Recruiter only)
router.get('/:applicationId/government-id', asyncHandler(GovernmentIdController.getGovernmentId.bind(GovernmentIdController)));

// Update government ID (only at Offer stage, Admin or owning Recruiter)
router.patch('/:applicationId/government-id', asyncHandler(GovernmentIdController.updateGovernmentId.bind(GovernmentIdController)));

// Check if user can access government ID
router.get('/:applicationId/government-id/access', asyncHandler(GovernmentIdController.canAccessGovernmentId.bind(GovernmentIdController)));

export default router;
