import dotenv from 'dotenv';
import { initWorker } from './scheduler/initialization';
import logger from './utils/logger';
import { prisma } from './database/prismaClient';

dotenv.config();

async function main() {
  logger.info('🚀 Kestrel Hire Worker starting...');

  // Connect to database
  try {
    await prisma.$connect();
    logger.info('✅ Worker database connected');
  } catch (err) {
    logger.error('❌ Worker database connection failed:', err);
    process.exit(1);
  }

  // Start scheduler + cron jobs
  await initWorker();

  logger.info('🟢 Worker is running. Press Ctrl+C to stop.');
}

main().catch((err) => {
  logger.error('Fatal worker startup error:', err);
  process.exit(1);
});
