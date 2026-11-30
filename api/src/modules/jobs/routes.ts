import { Router } from 'express';
import { JobsController } from './controllers/jobsController';
import { authMiddleware } from '../auth/middleware/auth';
import { tenantScope } from '../auth/middleware/tenant';
import { asyncHandler } from '../../middleware/errorHandler';

const router = Router();

// All job routes require authentication and tenant scoping
router.use(authMiddleware);
router.use(tenantScope);

router.get('/', asyncHandler(JobsController.getJobs.bind(JobsController)));
router.get('/:jobId', asyncHandler(JobsController.getJobById.bind(JobsController)));
router.post('/', asyncHandler(JobsController.createJob.bind(JobsController)));
router.patch('/:jobId', asyncHandler(JobsController.updateJob.bind(JobsController)));
router.delete('/:jobId', asyncHandler(JobsController.deleteJob.bind(JobsController)));

export default router;
