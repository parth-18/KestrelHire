import { PrismaClient } from '@prisma/client';
import { calculateBusinessDaysElapsed } from '../../../utils/stale/staleCalculator';
import { getEmailService } from '../../email/services/emailService';
import logger from '../../../utils/logger';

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
  /**
   * Send interviewer assignment notification email
   * Called when an interviewer is assigned to an application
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

      const emailService = getEmailService();
      const appUrl = process.env.APP_URL || 'http://localhost:3000';
      const applicationLink = `${appUrl}/applications/${applicationId}`;

      const result = await emailService.sendAssignmentEmail({
        interviewerEmail: interviewer.email,
        interviewerName: interviewer.fullName,
        candidateName: application.candidate?.fullName || 'Unknown',
        jobTitle: application.job?.title || 'Unknown',
        stage: application.currentStage,
        applicationLink,
      });

      // Create notification record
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
      return { success: false, error: error instanceof Error ? error.message : 'Failed to send notification' };
    }
  }

  /**
   * Send daily interviewer summary emails
   * Called by worker service at 08:00 in each interviewer's timezone
   */
  static async sendDailyInterviewerSummaries(options: SummaryOptions = {}) {
    const result: NotificationResult = {
      success: true,
      sent: 0,
      failed: 0,
      errors: [],
    };

    try {
      // Get all active interviewers (optionally scoped to organisation)
      const interviewers = await prisma.user.findMany({
        where: {
          role: 'interviewer',
          isActive: true,
          ...(options.organisationId ? { organisationId: options.organisationId } : {}),
        },
        include: {
          organisation: true,
        },
      });

      const emailService = getEmailService();
      const appUrl = process.env.APP_URL || 'http://localhost:3000';

      for (const interviewer of interviewers) {
        try {
          const tz = interviewer.timezone || interviewer.organisation?.timezone || 'UTC';
          const { hour, localDate } = getLocalHourAndDate(tz);

          if (options.respectScheduleWindow && hour < 8) {
            continue; // Not yet 08:00 in interviewer's timezone
          }

          // Check if already sent for this local date (prevent duplicates)
          if (await hasSentSummaryForLocalDate(interviewer.id, 'interviewer_summary', localDate)) {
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
            .filter((a: any) => a.application && (!a.application.feedbacks || a.application.feedbacks.length === 0))
            .map((a: any) => ({
              candidateName: a.application.candidate?.fullName || 'Unknown',
              jobTitle: a.application.job?.title || 'Unknown',
              assignmentDate: a.assignedAt,
              applicationLink: `${appUrl}/applications/${a.applicationId}`,
            }));

          if (pendingApplications.length === 0) {
            continue; // No pending feedback, skip email
          }

          const emailResult = await emailService.sendInterviewerSummaryEmail({
            interviewerEmail: interviewer.email,
            interviewerName: interviewer.fullName,
            applications: pendingApplications,
            localDate,
          });

          // Create notification record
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
          } else {
            result.failed += 1;
            result.errors.push(emailResult.error || 'Unknown error');
          }
        } catch (error) {
          result.failed += 1;
          result.errors.push(`Interviewer ${interviewer.id}: ${error instanceof Error ? error.message : 'Unknown error'}`);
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
   * Send daily recruiter stale application summary emails
   * Called by worker service at 08:00 in each recruiter's timezone
   */
  static async sendDailyRecruiterStaleSummaries(options: SummaryOptions = {}) {
    const result: NotificationResult = {
      success: true,
      sent: 0,
      failed: 0,
      errors: [],
    };

    try {
      // Get all active recruiters (optionally scoped to organisation)
      const recruiters = await prisma.user.findMany({
        where: {
          role: 'recruiter',
          isActive: true,
          ...(options.organisationId ? { organisationId: options.organisationId } : {}),
        },
        include: {
          organisation: true,
        },
      });

      const emailService = getEmailService();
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
            continue; // Not yet 08:00 in recruiter's timezone
          }

          // Check if already sent for this local date (prevent duplicates)
          if (await hasSentSummaryForLocalDate(recruiter.id, 'recruiter_stale_summary', localDate)) {
            continue;
          }

          // Get recruiter's active applications (non-terminal)
          const applications = await prisma.application.findMany({
            where: {
              organisationId: recruiter.organisationId,
              ownerRecruiterId: recruiter.id,
              currentStage: {
                notIn: ['hired', 'rejected', 'withdrawn'],
              },
            },
            include: {
              candidate: { select: { fullName: true } },
              job: { select: { title: true } },
            },
          });

          // Calculate stale applications using organisation timezone (FR-09)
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

          if (staleApplications.length === 0) {
            continue; // No stale applications, skip email
          }

          const emailResult = await emailService.sendRecruiterStaleSummaryEmail({
            recruiterEmail: recruiter.email,
            recruiterName: recruiter.fullName,
            applications: staleApplications,
            localDate,
          });

          // Create notification record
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
          } else {
            result.failed += 1;
            result.errors.push(emailResult.error || 'Unknown error');
          }
        } catch (error) {
          result.failed += 1;
          result.errors.push(`Recruiter ${recruiter.id}: ${error instanceof Error ? error.message : 'Unknown error'}`);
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
   * Manual trigger for summary emails (Admin only)
   * Used for testing
   */
  static async triggerSummaryEmails(
    organisationId: string,
    userId: string,
    summaryType: 'interviewer' | 'recruiter' | 'all'
  ) {
    try {
      const results: any = {};

      if (summaryType === 'interviewer' || summaryType === 'all') {
        results.interviewer = await this.sendDailyInterviewerSummaries({
          organisationId,
          respectScheduleWindow: false,
        });
      }

      if (summaryType === 'recruiter' || summaryType === 'all') {
        results.recruiter = await this.sendDailyRecruiterStaleSummaries({
          organisationId,
          respectScheduleWindow: false,
        });
      }

      logger.info(`Manual summary email trigger: ${summaryType} for org ${organisationId} by user ${userId}`);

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

  /**
   * Get notification history for a user
   */
  static async getUserNotifications(
    userId: string,
    page = 1,
    limit = 50
  ) {
    const skip = (page - 1) * limit;

    const [notifications, total] = await Promise.all([
      prisma.notification.findMany({
        where: { userId },
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
      }),
      prisma.notification.count({ where: { userId } }),
    ]);

    return {
      notifications,
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }
}

export default NotificationService;
