import { Router } from 'express';
import { CandidatesController } from './controllers/candidatesController';
import { authMiddleware } from '../auth/middleware/auth';
import { tenantScope } from '../auth/middleware/tenant';
import { asyncHandler } from '../../middleware/errorHandler';

const router = Router();

// All candidate routes require authentication and tenant scoping
router.use(authMiddleware);
router.use(tenantScope);

router.get('/', asyncHandler(CandidatesController.getCandidates.bind(CandidatesController)));
router.get('/:candidateId', asyncHandler(CandidatesController.getCandidateById.bind(CandidatesController)));
router.patch('/:candidateId', asyncHandler(CandidatesController.updateCandidate.bind(CandidatesController)));
router.patch('/:candidateId/correction', asyncHandler(CandidatesController.correctExtractionValues.bind(CandidatesController)));

export default router;
