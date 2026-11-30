import { Router } from 'express';
import { WorkflowController } from './controllers/workflowController';
import { authMiddleware } from '../auth/middleware/auth';
import { tenantScope } from '../auth/middleware/tenant';
import { asyncHandler } from '../../middleware/errorHandler';

const router = Router();

// All workflow routes require authentication and tenant scoping
router.use(authMiddleware);
router.use(tenantScope);

// Get allowed transitions for an application
router.get('/:applicationId/transitions', asyncHandler(WorkflowController.getAllowedTransitions.bind(WorkflowController)));

// Change application stage
router.patch('/:applicationId/stage', asyncHandler(WorkflowController.changeStage.bind(WorkflowController)));

// Reject application with reason
router.patch('/:applicationId/rejection', asyncHandler(WorkflowController.rejectApplication.bind(WorkflowController)));

// Withdraw application
router.patch('/:applicationId/withdraw', asyncHandler(WorkflowController.withdrawApplication.bind(WorkflowController)));

// Hire application
router.patch('/:applicationId/hire', asyncHandler(WorkflowController.hireApplication.bind(WorkflowController)));

export default router;
