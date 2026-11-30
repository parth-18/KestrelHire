import { Request, Response } from 'express';
import { PrismaClient, ApplicationStage } from '@prisma/client';
import logger from '../../../utils/logger';

const prisma = new PrismaClient();

export class ApplicationsController {
  static async createApplication(req: Request, res: Response) {
    try {
      const { organisationId } = req as any;
      const { jobId, candidateId } = req.body;
      const userId = req.user?.id;

      if (!userId) {
        return res.status(401).json({ error: 'Authentication required' });
      }

      if (!jobId || !candidateId) {
        return res.status(400).json({ error: 'Job ID and candidate ID are required' });
      }

      // Verify job exists in organisation
      const job = await prisma.job.findFirst({
        where: {
          id: jobId,
          organisationId,
          status: 'open',
        },
      });

      if (!job) {
        return res.status(404).json({ error: 'Job not found or not open' });
      }

      // Verify candidate belongs to organisation
      const candidate = await prisma.candidate.findFirst({
        where: {
          id: candidateId,
          organisationId,
        },
      });

      if (!candidate) {
        return res.status(404).json({ error: 'Candidate not found' });
      }

      // Get owner recruiter - default to authenticated user if recruiter
      let ownerRecruiterId: string = userId;
      if (req.user?.role === 'admin' && req.body.ownerRecruiterId) {
        ownerRecruiterId = req.body.ownerRecruiterId;
      }

      const application = await prisma.application.create({
        data: {
          organisationId,
          candidateId,
          jobId,
          ownerRecruiterId,
          currentStage: ApplicationStage.applied,
        },
        include: {
          candidate: true,
          job: true,
          ownerRecruiter: true,
        },
      });

      // Create stage history record
      await prisma.applicationStageHistory.create({
        data: {
          organisationId,
          applicationId: application.id,
          newStage: ApplicationStage.applied,
          changedBy: userId,
        },
      });

      // Create audit log
      await prisma.auditLog.create({
        data: {
          organisationId,
          applicationId: application.id,
          actorUserId: userId,
          action: 'application_created',
          newValue: {
            applicationId: application.id,
            candidateId,
            jobId,
            stage: ApplicationStage.applied,
          },
        },
      });

      logger.info(`Application created: ${application.id} for job ${jobId}`);
      res.status(201).json(application);
    } catch (error) {
      logger.error('Create application error:', error);
      res.status(500).json({ error: 'Failed to create application' });
    }
  }

  static async getApplications(req: Request, res: Response) {
    try {
      const { organisationId, userRole } = req as any;
      const userId = req.user?.id;
      const {
        stage,
        job,
        interviewer,
        dateFrom,
        dateTo,
        stale,
        search,
        sortBy = 'createdAt',
        sortOrder = 'desc',
        page = 1,
        limit = 20,
      } = req.query;

      const where: any = {
        organisationId,
      };

      // Stage filter
      if (stage) {
        where.currentStage = stage;
      }

      // Job filter
      if (job) {
        where.jobId = job;
      }

      // Date range filter
      if (dateFrom || dateTo) {
        where.createdAt = {};
        if (dateFrom) where.createdAt.gte = new Date(dateFrom as string);
        if (dateTo) where.createdAt.lte = new Date(dateTo as string);
      }

      // Search filter (candidate name/email/phone or job title)
      if (search) {
        where.OR = [
          {
            candidate: {
              OR: [
                { fullName: { contains: search as string } },
                { email: { contains: search as string } },
                { phone: { contains: search as string } },
              ],
            },
          },
          {
            job: {
              title: { contains: search as string },
            },
          },
        ];
      }

      // Role-based filtering
      if (userRole === 'recruiter') {
        where.ownerRecruiterId = userId;
      } else if (userRole === 'interviewer') {
        // Interviewer can only see assigned applications
        where.assignments = {
          some: {
            interviewerId: userId,
            isActive: true,
          },
        };
      }

      // Stale filter would be handled separately (requires calculation)
      if (stale === 'true') {
        // This will be computed post-query for now
      }

      const skip = (parseInt(page as string) - 1) * parseInt(limit as string);
      const take = parseInt(limit as string);
      const sortableFields = new Set(['createdAt', 'updatedAt', 'currentStage']);
      const orderField = sortableFields.has(sortBy as string) ? sortBy as string : 'createdAt';
      const orderDirection = sortOrder === 'asc' ? 'asc' : 'desc';

      const [applications, total] = await Promise.all([
        prisma.application.findMany({
          where,
          include: {
            candidate: true,
            job: true,
            ownerRecruiter: {
              select: { id: true, fullName: true, email: true },
            },
            assignments: {
              where: { isActive: true },
              include: {
                interviewer: {
                  select: { id: true, fullName: true, email: true },
                },
              },
            },
            feedbacks: {
              orderBy: { submittedAt: 'desc' },
              take: 1,
            },
          },
          orderBy: { [orderField]: orderDirection },
          skip,
          take,
        }),
        prisma.application.count({ where }),
      ]);

      res.status(200).json({
        applications,
        pagination: {
          total,
          page: parseInt(page as string),
          limit: parseInt(limit as string),
          totalPages: Math.ceil(total / parseInt(limit as string)),
        },
      });
    } catch (error) {
      logger.error('Get applications error:', error);
      res.status(500).json({ error: 'Failed to fetch applications' });
    }
  }

  static async getApplicationById(req: Request, res: Response) {
    try {
      const { organisationId, userRole } = req as any;
      const userId = req.user?.id;
      const { applicationId } = req.params;

      if (!userId) {
        return res.status(401).json({ error: 'Authentication required' });
      }

      const application = await prisma.application.findFirst({
        where: {
          id: applicationId,
          organisationId,
        },
        include: {
          candidate: true,
          job: true,
          ownerRecruiter: {
            select: { id: true, fullName: true, email: true, role: true },
          },
          assignments: {
            where: { isActive: true },
            include: {
              interviewer: {
                select: { id: true, fullName: true, email: true },
              },
            },
          },
          feedbacks: {
            orderBy: { submittedAt: 'desc' },
          },
          stageHistory: {
            orderBy: { createdAt: 'desc' },
          },
        },
      });

      if (!application) {
        return res.status(404).json({ error: 'Application not found' });
      }

      // Role-based access check
      if (userRole === 'recruiter' && application.ownerRecruiterId !== userId) {
        return res.status(403).json({ error: 'Access denied to this application' });
      }

      if (userRole === 'interviewer') {
        const hasAssignment = application.assignments.some(
          (a: any) => a.interviewerId === userId && a.isActive
        );
        if (!hasAssignment) {
          return res.status(403).json({ error: 'Access denied to this application' });
        }
      }

      res.status(200).json(application);
    } catch (error) {
      logger.error('Get application by ID error:', error);
      res.status(500).json({ error: 'Failed to fetch application' });
    }
  }

  static async updateApplication(req: Request, res: Response) {
    try {
      const { organisationId, userRole } = req as any;
      const userId = req.user?.id;
      const { applicationId } = req.params;
      const updates = req.body;

      if (!userId) {
        return res.status(401).json({ error: 'Authentication required' });
      }

      const application = await prisma.application.findFirst({
        where: {
          id: applicationId,
          organisationId,
        },
      });

      if (!application) {
        return res.status(404).json({ error: 'Application not found' });
      }

      // Role-based access check
      if (userRole === 'recruiter' && application.ownerRecruiterId !== userId) {
        return res.status(403).json({ error: 'Access denied to this application' });
      }

      const updated = await prisma.application.update({
        where: { id: applicationId },
        data: updates,
        include: {
          candidate: true,
          job: true,
        },
      });

      // Create audit log
      await prisma.auditLog.create({
        data: {
          organisationId,
          applicationId,
          actorUserId: userId,
          action: 'candidate_edited',
          oldValue: { ...application },
          newValue: { ...updates },
        },
      });

      logger.info(`Application updated: ${applicationId}`);
      res.status(200).json(updated);
    } catch (error) {
      logger.error('Update application error:', error);
      res.status(500).json({ error: 'Failed to update application' });
    }
  }

  static async withdrawApplication(req: Request, res: Response) {
    try {
      const { organisationId, userRole } = req as any;
      const userId = req.user?.id;
      const { applicationId } = req.params;

      if (!userId) {
        return res.status(401).json({ error: 'Authentication required' });
      }

      const application = await prisma.application.findFirst({
        where: {
          id: applicationId,
          organisationId,
        },
      });

      if (!application) {
        return res.status(404).json({ error: 'Application not found' });
      }

      // Only Applied, Screening, Interview stages can be withdrawn
      const withdrawableStages: ApplicationStage[] = [
        ApplicationStage.applied,
        ApplicationStage.screening,
        ApplicationStage.interview,
      ];

      if (!withdrawableStages.includes(application.currentStage)) {
        return res.status(400).json({
          error: `Cannot withdraw application in stage ${application.currentStage}`,
        });
      }

      const updated = await prisma.application.update({
        where: { id: applicationId },
        data: {
          currentStage: ApplicationStage.withdrawn,
          stageChangedAt: new Date(),
        },
      });

      // Create stage history
      await prisma.applicationStageHistory.create({
        data: {
          organisationId,
          applicationId,
          previousStage: application.currentStage,
          newStage: ApplicationStage.withdrawn,
          changedBy: userId,
        },
      });

      // Create audit log
      await prisma.auditLog.create({
        data: {
          organisationId,
          applicationId,
          actorUserId: userId,
          action: 'application_withdrawn',
          newValue: {
            stage: ApplicationStage.withdrawn,
          },
        },
      });

      logger.info(`Application withdrawn: ${applicationId}`);
      res.status(200).json(updated);
    } catch (error) {
      logger.error('Withdraw application error:', error);
      res.status(500).json({ error: 'Failed to withdraw application' });
    }
  }
}

export default ApplicationsController;
