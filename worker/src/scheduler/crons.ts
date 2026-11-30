import cron from 'cron';
import logger from '../utils/logger';
import { NotificationService } from '../modules/notifications/notificationService';
import { WebhookRetryService } from '../modules/webhooks/webhookRetryService';

const { CronJob } = cron;

export class Crons {
  private static jobs: cron.CronJob[] = [];

  /**
   * Initialize all scheduled cron jobs.
   * 
   * Email scheduling strategy:
   * - We run the job at 08:00 UTC.
   * - The NotificationService.sendDailyInterviewerSummaries() and
   *   sendDailyRecruiterStaleSummaries() methods handle per-user timezone
   *   awareness by checking if 08:00 has passed in each user's local timezone.
   *   They also prevent duplicate sends for the same user+type+local-date.
   *
   * Additionally, we run a broader pass every 30 minutes to catch users in
   * timezones where 08:00 may fall between hourly checks.
   */
  static initializeJobs(): void {
    // Daily interviewer summary — check every 15 minutes for users whose local time >= 08:00
    const interviewerDailySummary = new CronJob(
      '*/15 * * * *',
      async () => {
        logger.info('⏰ [CRON] Checking daily interviewer summaries (08:00 local)');
        try {
          const result = await NotificationService.sendDailyInterviewerSummaries({
            respectScheduleWindow: true,
          });
          if (result.sent > 0 || result.failed > 0) {
            logger.info('✅ [CRON] Interviewer summary done', {
              sent: result.sent,
              failed: result.failed,
            });
          }
        } catch (err) {
          logger.error('❌ [CRON] Interviewer summary failed', err);
        }
      },
      null,
      true,
      'UTC'
    );

    // Daily recruiter stale summary — check every 15 minutes for users whose local time >= 08:00
    const recruiterDailySummary = new CronJob(
      '*/15 * * * *',
      async () => {
        logger.info('⏰ [CRON] Checking daily recruiter stale summaries (08:00 local)');
        try {
          const result = await NotificationService.sendDailyRecruiterStaleSummaries({
            respectScheduleWindow: true,
          });
          if (result.sent > 0 || result.failed > 0) {
            logger.info('✅ [CRON] Recruiter stale summary done', {
              sent: result.sent,
              failed: result.failed,
            });
          }
        } catch (err) {
          logger.error('❌ [CRON] Recruiter stale summary failed', err);
        }
      },
      null,
      true,
      'UTC'
    );

    // Retry failed webhook deliveries every 5 minutes
    const webhookRetry = new CronJob(
      '*/5 * * * *',
      async () => {
        logger.info('⏰ [CRON] Retrying failed webhook deliveries');
        try {
          const results = await WebhookRetryService.retryFailedDeliveries();
          if (results.length > 0) {
            logger.info(`✅ [CRON] Webhook retry: processed ${results.length} deliveries`);
          }
        } catch (err) {
          logger.error('❌ [CRON] Webhook retry failed', err);
        }
      },
      null,
      true,
      'UTC'
    );

    this.jobs = [interviewerDailySummary, recruiterDailySummary, webhookRetry];

    // Start all jobs
    this.jobs.forEach((job) => job.start());
    logger.info(`📅 [CRON] ${this.jobs.length} cron jobs started`);
  }

  static stopAll(): void {
    this.jobs.forEach((job) => job.stop());
    logger.info('🛑 [CRON] All cron jobs stopped');
  }
}
