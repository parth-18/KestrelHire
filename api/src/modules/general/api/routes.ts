import Router from 'express';
import logger from '../../../utils/logger';

const router = Router();

router.get('/', async (req, res) => {
  res.status(200).json({ message: 'General API routes available' });
});

export default router;
