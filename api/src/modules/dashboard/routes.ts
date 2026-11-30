import { Router } from 'express';
import { DashboardController } from './controllers/dashboardController';
import { authMiddleware } from '../auth/middleware/auth';
import { tenantScope } from '../auth/middleware/tenant';
import { asyncHandler } from '../../middleware/errorHandler';

const router = Router();

// All dashboard routes require authentication and tenant scoping
router.use(authMiddleware);
router.use(tenantScope);

router.get('/summary', asyncHandler(DashboardController.getSummary.bind(DashboardController)));
router.get('/stages', asyncHandler(DashboardController.getStages.bind(DashboardController)));
router.get('/stage-duration', asyncHandler(DashboardController.getStageDuration.bind(DashboardController)));
router.get('/stale', asyncHandler(DashboardController.getStale.bind(DashboardController)));
router.get('/feedback', asyncHandler(DashboardController.getFeedback.bind(DashboardController)));

export default router;
