import { Router } from 'express';
import { OrganisationSettingsController } from './controllers/organisationSettingsController';
import { authMiddleware } from '../auth/middleware/auth';
import { tenantScope } from '../auth/middleware/tenant';
import { requireAdmin } from '../auth/middleware/role';
import { asyncHandler } from '../../middleware/errorHandler';

const router = Router();

// All organisation settings routes require authentication, tenant scoping, and admin role
router.use(authMiddleware);
router.use(tenantScope);
router.use(requireAdmin);

router.get('/settings', asyncHandler(OrganisationSettingsController.getSettings.bind(OrganisationSettingsController)));
router.patch('/settings', asyncHandler(OrganisationSettingsController.updateSettings.bind(OrganisationSettingsController)));

export default router;
