import { Router } from 'express';
import { AuditController } from './controllers/auditController';
import { authMiddleware } from '../auth/middleware/auth';
import { tenantScope } from '../auth/middleware/tenant';
import { requireAdmin } from '../auth/middleware/role';
import { asyncHandler } from '../../middleware/errorHandler';

const router = Router();

// All audit routes require authentication and tenant scoping
router.use(authMiddleware);
router.use(tenantScope);

// Get audit logs for a specific application
router.get('/applications/:applicationId/audit', asyncHandler(AuditController.getApplicationAuditLogs.bind(AuditController)));

// Get organisation-wide audit logs (Admin only)
router.get('/audit', requireAdmin, asyncHandler(AuditController.getOrganisationAuditLogs.bind(AuditController)));

// Get available audit actions for filtering
router.get('/audit/actions', asyncHandler(AuditController.getAuditActions.bind(AuditController)));

export default router;
