import { Crons } from './crons';
import logger from '../utils/logger';

export async function initWorker(): Promise<void> {
  try {
    logger.info('🚀 Initializing Kestrel Hire Worker...');

    // Start cron jobs (email summaries + webhook retries)
    Crons.initializeJobs();
    logger.info('✅ Worker initialization complete');
  } catch (error) {
    logger.error('❌ Worker initialization failed:', error);
    throw error;
  }
}

// Graceful shutdown
process.on('SIGTERM', () => {
  logger.info('🛑 SIGTERM received — stopping worker');
  Crons.stopAll();
  process.exit(0);
});

process.on('SIGINT', () => {
  logger.info('🛑 SIGINT received — stopping worker');
  Crons.stopAll();
  process.exit(0);
});
