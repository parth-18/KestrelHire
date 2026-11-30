import Router from 'express';
import healthCheckRoutes from './healthcheck/routes';

const router = Router();

// General routes
router.use('/healthcheck', healthCheckRoutes);

export default router;
