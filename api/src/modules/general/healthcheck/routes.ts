import Router from 'express';
import prisma from '../../../database/prismaClient';

const router = Router();

router.get('/', async (req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    const healthInfo = {
      status: 'healthy',
      timestamp: new Date().toISOString(),
      services: {
        database: 'healthy'
      }
    };

    res.status(200).json(healthInfo);
  } catch (error) {
    res.status(500).json({
      status: 'unhealthy',
      timestamp: new Date().toISOString(),
      services: { database: 'unavailable' }
    });
  }
});

export default router;
