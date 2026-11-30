import { Router } from 'express';
import { NotificationsController } from './controllers/notificationsController';
import { authMiddleware } from '../auth/middleware/auth';
import { tenantScope } from '../auth/middleware/tenant';
import { requireAdmin } from '../auth/middleware/role';
import { asyncHandler } from '../../middleware/errorHandler';

const router = Router();

// All notification routes require authentication and tenant scoping
router.use(authMiddleware);
router.use(tenantScope);

// Get user's notification history
router.get('/', asyncHandler(NotificationsController.getUserNotifications.bind(NotificationsController)));

// Manual trigger for summary emails (Admin only - for testing)
router.post('/trigger-summary', requireAdmin, asyncHandler(NotificationsController.triggerSummaryEmails.bind(NotificationsController)));

export default router;
