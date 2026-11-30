import { Router } from 'express';
import { ResumesController } from './controllers/resumesController';
import { authMiddleware } from '../auth/middleware/auth';
import { tenantScope } from '../auth/middleware/tenant';
import { asyncHandler } from '../../middleware/errorHandler';
import multer from 'multer';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 10 * 1024 * 1024, // 10 MB
  },
});

const router = Router();

// All resume routes require authentication and tenant scoping
router.use(authMiddleware);
router.use(tenantScope);

router.post('/:applicationId/resume', upload.single('resume'), asyncHandler(ResumesController.uploadResume.bind(ResumesController)));
router.get('/:applicationId/resume/status', asyncHandler(ResumesController.getResumeStatus.bind(ResumesController)));
router.get('/:applicationId/resume', asyncHandler(ResumesController.getResumeFile.bind(ResumesController)));
router.post('/:applicationId/resume/reprocess', asyncHandler(ResumesController.reprocessResume.bind(ResumesController)));
router.patch('/:applicationId/resume/correction', asyncHandler(ResumesController.correctExtractionValues.bind(ResumesController)));

export default router;
