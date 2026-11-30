import { Router } from 'express';
import { WebhookController } from './controllers/webhookController';
import { authMiddleware } from '../auth/middleware/auth';
import { tenantScope } from '../auth/middleware/tenant';
import { requireAdmin } from '../auth/middleware/role';
import { asyncHandler } from '../../middleware/errorHandler';

const router = Router();

// All webhook routes require authentication, tenant scoping, and admin role
router.use(authMiddleware);
router.use(tenantScope);
router.use(requireAdmin);

router.get('/', asyncHandler(WebhookController.getWebhooks.bind(WebhookController)));
router.post('/', asyncHandler(WebhookController.createWebhook.bind(WebhookController)));
router.patch('/:webhookId', asyncHandler(WebhookController.updateWebhook.bind(WebhookController)));
router.delete('/:webhookId', asyncHandler(WebhookController.deleteWebhook.bind(WebhookController)));
router.get('/:webhookId/deliveries', asyncHandler(WebhookController.getWebhookDeliveries.bind(WebhookController)));
router.post('/deliveries/retry', asyncHandler(WebhookController.retryFailedDeliveries.bind(WebhookController)));

export default router;
