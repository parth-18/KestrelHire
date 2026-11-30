import { PrismaClient } from '@prisma/client';
import { EmailService } from '../emails/emailService';
import { calculateBusinessDaysElapsed } from '../../utils/staleCalculator';
import logger from '../../utils/logger';

const prisma = new PrismaClient();

export interface NotificationResult {
  success: boolean;
  sent: number;
  failed: number;
  errors: string[];
}

export interface SummaryOptions {
  organisationId?: string;
  respectScheduleWindow?: boolean;
}

function getLocalHourAndDate(timezone: string): { hour: number; localDate: string } {
  const now = new Date();
  const tz = timezone || 'UTC';
  try {
    const hourStr = new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      hour: 'numeric',
      hour12: false,
    }).format(now);
    const hour = parseInt(hourStr, 10) % 24;
    const localDate = now.toLocaleDateString('en-CA', { timeZone: tz });
    return { hour, localDate };
  } catch {
    const hour = now.getUTCHours();
    const localDate = now.toISOString().slice(0, 10);
    return { hour, localDate };
  }
}

async function hasSentSummaryForLocalDate(
  userId: string,
  type: 'interviewer_summary' | 'recruiter_stale_summary',
  localDate: string
): Promise<boolean> {
  const since = new Date(Date.now() - 48 * 60 * 60 * 1000);
  const recent = await prisma.notification.findMany({
    where: {
      userId,
      type,
      scheduledAt: { gte: since },
    },
    select: { payload: true },
  });
  return recent.some((n) => (n.payload as any)?.date === localDate);
}

export class NotificationService {
  private static emailService = new EmailService();

  /**
   * Send interviewer assignment notification email.
   * Called externally (via API) when an interviewer is assigned to an application.
   */
  static async sendAssignmentNotification(
    interviewerId: string,
    applicationId: string,
    organisationId: string
  ) {
    try {
      const [interviewer, application] = await Promise.all([
        prisma.user.findUnique({
          where: { id: interviewerId },
          select: { id: true, fullName: true, email: true, timezone: true },
        }),
        prisma.application.findUnique({
          where: { id: applicationId },
          include: {
            candidate: { select: { fullName: true } },
            job: { select: { title: true } },
          },
        }),
      ]);

      if (!interviewer || !application) {
        logger.warn(`Cannot send assignment notification: interviewer or application not found`);
        return { success: false, error: 'User or application not found' };
      }

      const appUrl = process.env.APP_URL || 'http://localhost:3000';
      const applicationLink = `${appUrl}/applications/${applicationId}`;

      const result = await this.emailService.sendAssignmentEmail({
        interviewerEmail: interviewer.email,
        interviewerName: interviewer.fullName,
        candidateName: application.candidate?.fullName || 'Unknown',
        jobTitle: application.job?.title || 'Unknown',
        stage: application.currentStage,
        applicationLink,
      });

      await prisma.notification.create({
        data: {
          organisationId,
          userId: interviewerId,
          type: 'interviewer_assignment',
          status: result.success ? 'sent' : 'failed',
          payload: {
            applicationId,
            candidateName: application.candidate?.fullName,
            jobTitle: application.job?.title,
          },
          scheduledAt: new Date(),
          sentAt: result.success ? new Date() : null,
          error: result.error,
        },
      });

      return result;
    } catch (error) {
      logger.error('Send assignment notification error:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to send notification',
      };
    }
  }

  /**
   * Send daily interviewer summary emails.
   * Runs at 08:00 UTC daily. Checks per-user timezone to determine if 08:00
   * local time has passed for each interviewer, and prevents duplicate sends
   * for the same user+type+local-date.
   */
  static async sendDailyInterviewerSummaries(options: SummaryOptions = {}): Promise<NotificationResult> {
    const result: NotificationResult = {
      success: true,
      sent: 0,
      failed: 0,
      errors: [],
    };

    try {
      const interviewers = await prisma.user.findMany({
        where: {
          role: 'interviewer',
          isActive: true,
          ...(options.organisationId ? { organisationId: options.organisationId } : {}),
        },
        include: { organisation: true },
      });

      const appUrl = process.env.APP_URL || 'http://localhost:3000';

      for (const interviewer of interviewers) {
        try {
          const tz = interviewer.timezone || interviewer.organisation?.timezone || 'UTC';
          const { hour, localDate } = getLocalHourAndDate(tz);

          if (options.respectScheduleWindow && hour < 8) {
            continue;
          }

          if (await hasSentSummaryForLocalDate(interviewer.id, 'interviewer_summary', localDate)) {
            logger.info(`[NOTIFY] Interviewer summary already sent to ${interviewer.email} for ${localDate}`);
            continue;
          }

          // Get pending feedback applications for this interviewer
          const assignments = await prisma.interviewAssignment.findMany({
            where: {
              interviewerId: interviewer.id,
              isActive: true,
              organisationId: interviewer.organisationId,
              application: {
                currentStage: 'interview',
              },
            },
            include: {
              application: {
                include: {
                  candidate: { select: { fullName: true } },
                  job: { select: { title: true } },
                  feedbacks: {
                    where: { interviewerId: interviewer.id },
                  },
                },
              },
            },
          });

          // Filter: no feedback submitted yet
          const pendingApplications = assignments
            .filter((a) => !a.application.feedbacks || a.application.feedbacks.length === 0)
            .map((a) => ({
              candidateName: a.application.candidate?.fullName || 'Unknown',
              jobTitle: a.application.job?.title || 'Unknown',
              assignmentDate: a.assignedAt,
              applicationLink: `${appUrl}/applications/${a.applicationId}`,
            }));

          if (pendingApplications.length === 0) {
            continue;
          }

          const emailResult = await this.emailService.sendInterviewerSummaryEmail({
            interviewerEmail: interviewer.email,
            interviewerName: interviewer.fullName,
            applications: pendingApplications,
            localDate,
          });

          await prisma.notification.create({
            data: {
              organisationId: interviewer.organisationId,
              userId: interviewer.id,
              type: 'interviewer_summary',
              status: emailResult.success ? 'sent' : 'failed',
              payload: {
                applicationCount: pendingApplications.length,
                date: localDate,
              },
              scheduledAt: new Date(),
              sentAt: emailResult.success ? new Date() : null,
              error: emailResult.error,
            },
          });

          if (emailResult.success) {
            result.sent += 1;
            logger.info(`📧 Interviewer summary sent to ${interviewer.email}`);
          } else {
            result.failed += 1;
            result.errors.push(emailResult.error || 'Unknown error');
          }
        } catch (error) {
          result.failed += 1;
          result.errors.push(
            `Interviewer ${interviewer.id}: ${error instanceof Error ? error.message : 'Unknown error'}`
          );
        }
      }

      result.success = result.failed === 0;
      return result;
    } catch (error) {
      logger.error('Send daily interviewer summaries error:', error);
      return {
        success: false,
        sent: result.sent,
        failed: result.failed,
        errors: [...result.errors, error instanceof Error ? error.message : 'Unknown error'],
      };
    }
  }

  /**
   * Send daily recruiter stale application summary emails.
   */
  static async sendDailyRecruiterStaleSummaries(options: SummaryOptions = {}): Promise<NotificationResult> {
    const result: NotificationResult = {
      success: true,
      sent: 0,
      failed: 0,
      errors: [],
    };

    try {
      const recruiters = await prisma.user.findMany({
        where: {
          role: 'recruiter',
          isActive: true,
          ...(options.organisationId ? { organisationId: options.organisationId } : {}),
        },
        include: { organisation: true },
      });

      const appUrl = process.env.APP_URL || 'http://localhost:3000';

      for (const recruiter of recruiters) {
        try {
          const organisation = recruiter.organisation;
          if (!organisation) continue;

          const threshold = organisation.staleThresholdDays || 5;
          const orgTimezone = organisation.timezone || 'UTC';
          const recruiterTimezone = recruiter.timezone || orgTimezone;
          const { hour, localDate } = getLocalHourAndDate(recruiterTimezone);

          if (options.respectScheduleWindow && hour < 8) {
            continue;
          }

          if (await hasSentSummaryForLocalDate(recruiter.id, 'recruiter_stale_summary', localDate)) {
            logger.info(`[NOTIFY] Recruiter stale summary already sent to ${recruiter.email} for ${localDate}`);
            continue;
          }

          const applications = await prisma.application.findMany({
            where: {
              organisationId: recruiter.organisationId,
              ownerRecruiterId: recruiter.id,
              currentStage: { notIn: ['hired', 'rejected', 'withdrawn'] },
            },
            include: {
              candidate: { select: { fullName: true } },
              job: { select: { title: true } },
            },
          });

          const now = new Date();
          const staleApplications = applications
            .map((app) => ({
              app,
              daysElapsed: calculateBusinessDaysElapsed(
                app.stageChangedAt || app.createdAt,
                now,
                orgTimezone
              ),
            }))
            .filter(({ daysElapsed }) => daysElapsed >= threshold)
            .map(({ app, daysElapsed }) => ({
              candidateName: app.candidate?.fullName || 'Unknown',
              jobTitle: app.job?.title || 'Unknown',
              currentStage: app.currentStage,
              businessDaysSinceChange: daysElapsed,
              applicationLink: `${appUrl}/applications/${app.id}`,
            }));

          if (staleApplications.length === 0) continue;

          const emailResult = await this.emailService.sendRecruiterStaleSummaryEmail({
            recruiterEmail: recruiter.email,
            recruiterName: recruiter.fullName,
            applications: staleApplications,
            localDate,
          });

          await prisma.notification.create({
            data: {
              organisationId: recruiter.organisationId,
              userId: recruiter.id,
              type: 'recruiter_stale_summary',
              status: emailResult.success ? 'sent' : 'failed',
              payload: {
                staleCount: staleApplications.length,
                date: localDate,
              },
              scheduledAt: new Date(),
              sentAt: emailResult.success ? new Date() : null,
              error: emailResult.error,
            },
          });

          if (emailResult.success) {
            result.sent += 1;
            logger.info(`📧 Recruiter stale summary sent to ${recruiter.email}`);
          } else {
            result.failed += 1;
            result.errors.push(emailResult.error || 'Unknown error');
          }
        } catch (error) {
          result.failed += 1;
          result.errors.push(
            `Recruiter ${recruiter.id}: ${error instanceof Error ? error.message : 'Unknown error'}`
          );
        }
      }

      result.success = result.failed === 0;
      return result;
    } catch (error) {
      logger.error('Send daily recruiter stale summaries error:', error);
      return {
        success: false,
        sent: result.sent,
        failed: result.failed,
        errors: [...result.errors, error instanceof Error ? error.message : 'Unknown error'],
      };
    }
  }

  /**
   * Manual trigger for summary emails (Admin only - for testing).
   */
  static async triggerSummaryEmails(
    organisationId: string,
    userId: string,
    summaryType: 'interviewer' | 'recruiter' | 'all'
  ) {
    try {
      const results: Record<string, any> = {};

      if (summaryType === 'interviewer' || summaryType === 'all') {
        results.interviewer = await this.sendDailyInterviewerSummaries();
      }

      if (summaryType === 'recruiter' || summaryType === 'all') {
        results.recruiter = await this.sendDailyRecruiterStaleSummaries();
      }

      logger.info(`Manual summary email trigger: ${summaryType} by user ${userId}`);

      return {
        success: true,
        message: 'Summary emails triggered successfully',
        results,
      };
    } catch (error) {
      logger.error('Manual trigger summary emails error:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to trigger summary emails',
      };
    }
  }
}

export default NotificationService;
