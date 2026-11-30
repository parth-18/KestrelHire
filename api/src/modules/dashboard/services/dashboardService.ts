import { PrismaClient, ApplicationStage } from '@prisma/client';
import { calculateBusinessDaysElapsed } from '../../../utils/stale/staleCalculator';
import logger from '../../../utils/logger';

const prisma = new PrismaClient();

export interface DashboardMetrics {
  stageCounts: Array<{
    jobId: string;
    jobTitle: string;
    stage: string;
    count: number;
  }>;
  averageStageDuration: Array<{
    stage: string;
    averageDays: number;
    applicationCount: number;
  }>;
  staleCount: number;
  pendingFeedback: Array<{
    interviewerId: string;
    interviewerName: string;
    count: number;
    applications: Array<{
      id: string;
      candidateName: string;
      jobTitle: string;
      assignedAt: Date;
    }>;
  }>;
}

export class DashboardService {
  /**
   * Get dashboard summary with all metrics
   */
  static async getDashboardSummary(
    organisationId: string,
    userRole: string,
    userId: string,
    dateFrom?: Date,
    dateTo?: Date
  ) {
    try {
      const [stageCounts, averageDuration, staleCount, pendingFeedback] =
        await Promise.all([
          this.getStageCounts(organisationId, userRole, userId, dateFrom, dateTo),
          this.getAverageStageDuration(organisationId, userRole, userId, dateFrom, dateTo),
          this.getStaleCount(organisationId, userRole, userId),
          this.getPendingFeedback(organisationId, userRole, userId),
        ]);

      return {
        stageCounts,
        averageStageDuration: averageDuration,
        staleCount,
        pendingFeedback,
        generatedAt: new Date(),
      };
    } catch (error) {
      logger.error('Get dashboard summary error:', error);
      throw error;
    }
  }

  /**
   * Get application count per stage per job
   */
  static async getStageCounts(
    organisationId: string,
    userRole: string,
    userId: string,
    dateFrom?: Date,
    dateTo?: Date
  ) {
    const where: any = { organisationId };

    // Role-based scoping
    if (userRole === 'recruiter') {
      where.ownerRecruiterId = userId;
    } else if (userRole === 'interviewer') {
      where.assignments = {
        some: {
          interviewerId: userId,
          isActive: true,
        },
      };
    }

    // Date filter by creation date
    if (dateFrom || dateTo) {
      where.createdAt = {};
      if (dateFrom) where.createdAt.gte = dateFrom;
      if (dateTo) where.createdAt.lte = dateTo;
    }

    const applications = await prisma.application.findMany({
      where,
      include: {
        job: {
          select: { id: true, title: true },
        },
      },
    });

    // Group by job and stage
    const grouped: Record<string, Record<string, { jobTitle: string; count: number }>> = {};

    for (const app of applications) {
      const jobId = app.jobId;
      const stage = app.currentStage;
      const jobTitle = app.job?.title || 'Unknown';

      if (!grouped[jobId]) {
        grouped[jobId] = {};
      }
      if (!grouped[jobId][stage]) {
        grouped[jobId][stage] = { jobTitle, count: 0 };
      }
      grouped[jobId][stage].count += 1;
    }

    const result: Array<{
      jobId: string;
      jobTitle: string;
      stage: string;
      count: number;
    }> = [];

    for (const [jobId, stages] of Object.entries(grouped)) {
      for (const [stage, data] of Object.entries(stages)) {
        result.push({
          jobId,
          jobTitle: data.jobTitle,
          stage,
          count: data.count,
        });
      }
    }

    return result;
  }

  /**
   * Get average time spent in each stage
   * Calculates from stage history records for completed intervals
   */
  static async getAverageStageDuration(
    organisationId: string,
    userRole: string,
    userId: string,
    dateFrom?: Date,
    dateTo?: Date
  ) {
    const where: any = { organisationId };

    if (userRole === 'recruiter') {
      where.ownerRecruiterId = userId;
    } else if (userRole === 'interviewer') {
      where.assignments = {
        some: {
          interviewerId: userId,
          isActive: true,
        },
      };
    }

    if (dateFrom || dateTo) {
      where.createdAt = {};
      if (dateFrom) where.createdAt.gte = dateFrom;
      if (dateTo) where.createdAt.lte = dateTo;
    }

    const stageHistory = await prisma.applicationStageHistory.findMany({
      where,
      include: {
        application: {
          select: {
            id: true,
            currentStage: true,
            stageChangedAt: true,
          },
        },
      },
      orderBy: { createdAt: 'asc' },
    });

    // Group by application and calculate stage durations
    const appStages: Record<string, Array<{ stage: string; enteredAt: Date; leftAt?: Date }>> = {};

    for (const record of stageHistory) {
      const appId = record.applicationId;
      if (!appStages[appId]) {
        appStages[appId] = [];
      }

      // Find the previous stage record for this app
      const previousRecord = appStages[appId].find(
        (r) => r.stage === record.previousStage
      );

      if (previousRecord && !previousRecord.leftAt) {
        previousRecord.leftAt = record.createdAt;
      }

      appStages[appId].push({
        stage: record.newStage,
        enteredAt: record.createdAt,
      });
    }

    // Calculate duration for each completed stage interval
    const stageDurations: Record<string, { totalDays: number; count: number }> = {};

    for (const [appId, stages] of Object.entries(appStages)) {
      for (let i = 0; i < stages.length - 1; i++) {
        const current = stages[i];
        const next = stages[i + 1];

        if (current.leftAt) {
          const durationMs = current.leftAt.getTime() - current.enteredAt.getTime();
          const durationDays = durationMs / (1000 * 60 * 60 * 24);

          if (!stageDurations[current.stage]) {
            stageDurations[current.stage] = { totalDays: 0, count: 0 };
          }
          stageDurations[current.stage].totalDays += durationDays;
          stageDurations[current.stage].count += 1;
        }
      }
    }

    const result = Object.entries(stageDurations).map(([stage, data]) => ({
      stage,
      averageDays: Math.round((data.totalDays / data.count) * 100) / 100,
      applicationCount: data.count,
    }));

    return result;
  }

  /**
   * Get count of stale active applications
   */
  static async getStaleCount(
    organisationId: string,
    userRole: string,
    userId: string
  ) {
    const where: any = { organisationId };

    if (userRole === 'recruiter') {
      where.ownerRecruiterId = userId;
    } else if (userRole === 'interviewer') {
      where.assignments = {
        some: {
          interviewerId: userId,
          isActive: true,
        },
      };
    }

    // Exclude terminal stages
    where.currentStage = {
      notIn: ['hired', 'rejected', 'withdrawn'],
    };

    const applications = await prisma.application.findMany({
      where,
      include: {
        ownerRecruiter: {
          select: { timezone: true },
        },
      },
    });

    const organisation = await prisma.organisation.findUnique({
      where: { id: organisationId },
      select: {
        timezone: true,
        staleThresholdDays: true,
      },
    });

    const threshold = organisation?.staleThresholdDays || 5;
    const orgTimezone = organisation?.timezone || 'UTC';

    let staleCount = 0;

    for (const app of applications) {
      const userTimezone = app.ownerRecruiter?.timezone || orgTimezone;
      const isStale = calculateBusinessDaysElapsed(
        app.stageChangedAt || app.createdAt,
        new Date(),
        userTimezone
      ) >= threshold;

      if (isStale) {
        staleCount += 1;
      }
    }

    return staleCount;
  }

  /**
   * Get pending feedback count per interviewer
   * Applications in Interview stage with active assignment but no feedback
   */
  static async getPendingFeedback(
    organisationId: string,
    userRole: string,
    userId: string
  ) {
    const where: any = {
      organisationId,
      isActive: true,
    };

    if (userRole === 'interviewer') {
      where.interviewerId = userId;
    }

    const assignments = await prisma.interviewAssignment.findMany({
      where,
      include: {
        application: {
          include: {
            candidate: true,
            job: true,
            feedbacks: true,
          },
        },
        interviewer: {
          select: { id: true, fullName: true },
        },
      },
    });

    // Group by interviewer
    const interviewerMap: Record<string, {
      interviewerId: string;
      interviewerName: string;
      count: number;
      applications: Array<{
        id: string;
        candidateName: string;
        jobTitle: string;
        assignedAt: Date;
      }>;
    }> = {};

    for (const assignment of assignments) {
      const app = assignment.application;

      // Only count if in Interview stage AND no feedback submitted
      if (app.currentStage === 'interview' && (!app.feedbacks || app.feedbacks.length === 0)) {
        const interviewerId = assignment.interviewerId;

        if (!interviewerMap[interviewerId]) {
          interviewerMap[interviewerId] = {
            interviewerId,
            interviewerName: assignment.interviewer?.fullName || 'Unknown',
            count: 0,
            applications: [],
          };
        }

        interviewerMap[interviewerId].count += 1;
        interviewerMap[interviewerId].applications.push({
          id: app.id,
          candidateName: app.candidate?.fullName || 'Unknown',
          jobTitle: app.job?.title || 'Unknown',
          assignedAt: assignment.assignedAt,
        });
      }
    }

    return Object.values(interviewerMap);
  }
}

export default DashboardService;
