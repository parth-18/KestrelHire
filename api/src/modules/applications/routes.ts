import { Router } from 'express';
import { ApplicationsController } from './controllers/applicationsController';
import { authMiddleware } from '../auth/middleware/auth';
import { tenantScope } from '../auth/middleware/tenant';
import { asyncHandler } from '../../middleware/errorHandler';

const router = Router();

// All application routes require authentication and tenant scoping
router.use(authMiddleware);
router.use(tenantScope);

router.post('/', asyncHandler(ApplicationsController.createApplication.bind(ApplicationsController)));
router.get('/', asyncHandler(ApplicationsController.getApplications.bind(ApplicationsController)));
router.get('/:applicationId', asyncHandler(ApplicationsController.getApplicationById.bind(ApplicationsController)));
router.patch('/:applicationId', asyncHandler(ApplicationsController.updateApplication.bind(ApplicationsController)));
router.patch('/:applicationId/withdraw', asyncHandler(ApplicationsController.withdrawApplication.bind(ApplicationsController)));

export default router;
