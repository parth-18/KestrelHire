import { Router } from 'express';
import { InterviewController } from './controllers/interviewController';
import { authMiddleware } from '../auth/middleware/auth';
import { tenantScope } from '../auth/middleware/tenant';
import { asyncHandler } from '../../middleware/errorHandler';

const router = Router();

// All interview routes require authentication and tenant scoping
router.use(authMiddleware);
router.use(tenantScope);

// Assignment routes
router.post('/:applicationId/assign', asyncHandler(InterviewController.assignInterviewer.bind(InterviewController)));
router.patch('/:applicationId/assign', asyncHandler(InterviewController.reassignInterviewer.bind(InterviewController)));
router.get('/:applicationId/assignment', asyncHandler(InterviewController.getAssignment.bind(InterviewController)));
router.get('/:applicationId/assignment-history', asyncHandler(InterviewController.getAssignmentHistory.bind(InterviewController)));

// Feedback routes
router.post('/:applicationId/feedback', asyncHandler(InterviewController.submitFeedback.bind(InterviewController)));
router.get('/:applicationId/feedback', asyncHandler(InterviewController.getFeedback.bind(InterviewController)));
router.get('/pending-feedback', asyncHandler(InterviewController.getPendingFeedback.bind(InterviewController)));
router.get('/:applicationId/can-submit-feedback', asyncHandler(InterviewController.canSubmitFeedback.bind(InterviewController)));

export default router;
