import { Router } from 'express';
import logger from '../../../utils/logger';

const router = Router();

router.get('/', async (req, res) => {
  res.status(200).json({ 
    message: 'Auth API routes available',
    endpoints: {
      login: 'POST /api/v1/auth/login',
      logout: 'POST /api/v1/auth/logout',
      me: 'GET /api/v1/auth/me'
    }
  });
});

export default router;
