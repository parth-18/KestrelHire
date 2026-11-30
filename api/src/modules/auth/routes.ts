import { Router } from 'express';
import { AuthController } from './controllers/authController';
import { authMiddleware } from './middleware/auth';
import { asyncHandler } from '../../middleware/errorHandler';

const router = Router();

// Public routes
router.post('/login', asyncHandler(AuthController.login.bind(AuthController)));
router.post('/logout', authMiddleware, asyncHandler(AuthController.logout.bind(AuthController)));
router.get('/me', authMiddleware, asyncHandler(AuthController.getCurrentUser.bind(AuthController)));

export default router;
