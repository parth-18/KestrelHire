import { Router } from 'express';
import { UsersController } from './controllers/usersController';
import { authMiddleware } from '../auth/middleware/auth';
import { tenantScope } from '../auth/middleware/tenant';
import { requireAdmin } from '../auth/middleware/role';
import { asyncHandler } from '../../middleware/errorHandler';
import { csvUpload } from '../../utils/multer';

const router = Router();

// All user routes require authentication and tenant scoping
router.use(authMiddleware);
router.use(tenantScope);

// Get users (Admin/Recruiter can see org users, Interviewer sees only self)
router.get('/', asyncHandler(UsersController.getUsers.bind(UsersController)));

// Create user (Admin only)
router.post('/', requireAdmin, asyncHandler(UsersController.createUser.bind(UsersController)));

// Update user status (Admin only)
router.patch('/:userId/status', requireAdmin, asyncHandler(UsersController.updateUserStatus.bind(UsersController)));

// CSV import (Admin only)
router.post('/import', requireAdmin, csvUpload.single('file'), asyncHandler(UsersController.importUsers.bind(UsersController)));

// Validate CSV file before import (Admin only)
router.post('/import/validate', requireAdmin, csvUpload.single('file'), asyncHandler(UsersController.validateCsvFile.bind(UsersController)));

export default router;
