import { PrismaClient, ApplicationStage, Role } from '@prisma/client';
import { Application } from '@prisma/client';
import logger from '../../../utils/logger';

const prisma = new PrismaClient();

export class ApplicationService {
  static async getApplications(organisationId: string, userId: string, userRole: Role) {
    const applications = await prisma.application.findMany({
      where: {
        organisationId,
      },
      include: {
        candidate: true,
        job: true,
        ownerRecruiter: true,
      },
    });

    return applications;
  }

  static async getApplicationById(organisationId: string, applicationId: string, userId: string, userRole: Role) {
    const application = await prisma.application.findUnique({
      where: {
        id: applicationId,
        organisationId
      },
      include: {
        candidate: true,
        job: true,
        ownerRecruiter: true,
        assignments: {
          where: { isActive: true }
        },
        feedbacks: {
          orderBy: {
            submittedAt: 'desc'
          }
        },
        stageHistory: {
          orderBy: {
            createdAt: 'desc'
          }
        }
      },
    });

    return application;
  }

  static async createApplication(organisationId: string, data: any) {
    const application = await prisma.application.create({
      data: {
        organisationId,
        ...data
      },
      include: {
        candidate: true,
        job: true,
      }
    });

    return application;
  }

  static async updateStage(
    applicationId: string,
    newStage: ApplicationStage,
    userId: string,
    reason?: string
  ) {
    // Check if user has permission to change stage
    const application = await prisma.application.findUnique({
      where: { id: applicationId },
      include: { ownerRecruiter: true }
    });

    if (!application || application.organisationId !== userId) {
      throw new Error('Application not found or permission denied');
    }

    const userIdOrganisationId = application.ownerRecruiter.organisationId;
    
    if (userId !== application.ownerRecruiter.id) {
      return { error: 'You can only change stage for applications you own.' };
    }

    // Check if transition is valid
    const validTransitions = {
      [ApplicationStage.applied]: [ApplicationStage.screening, ApplicationStage.rejected, ApplicationStage.withdrawn],
      [ApplicationStage.screening]: [ApplicationStage.interview, ApplicationStage.rejected, ApplicationStage.withdrawn],
      [ApplicationStage.interview]: [ApplicationStage.offer, ApplicationStage.rejected, ApplicationStage.withdrawn],
      [ApplicationStage.offer]: [ApplicationStage.hired, ApplicationStage.rejected, ApplicationStage.withdrawn],
    };

    const currentTransitions = validTransitions[application.currentStage as keyof typeof validTransitions] || [];
    if (!currentTransitions.includes(newStage)) {
      return { error: `Invalid stage transition from ${application.currentStage} to ${newStage}` };
    }

    // Check if already in terminal state
    if ([ApplicationStage.hired, ApplicationStage.rejected, ApplicationStage.withdrawn].includes(application.currentStage)) {
      return { error: 'Cannot change stage for application in terminal state' };
    }

    // All checks passed, proceed with update
    const updatedApplication = await prisma.$transaction(async (tx) => {
      const application = await tx.application.update({
        where: { id: applicationId },
        data: {
          currentStage: newStage,
          stageChangedAt: new Date(),
          updatedAt: new Date()
        }
      });

      // Record stage history
      await tx.applicationStageHistory.create({
        data: {
          organisationId: application.organisationId,
          applicationId,
          previousStage: application.currentStage,
          newStage,
          changedBy: userId,
          reason
        }
      });

      // Update audit logs
      await tx.auditLog.create({
        data: {
          organisationId: application.organisationId,
          applicationId,
          actorUserId: userId,
          action: 'stage_changed',
          newValue: {
            fromStage: application.currentStage,
            toStage: newStage
          }
        }
      });

      return application;
    });

    return updatedApplication;
  }

  static async getOwnerOrganisationId(applicationId: string) {
    const application = await prisma.application.findUnique({
      where: { id: applicationId },
      include: { ownerRecruiter: true }
    });

    return application ? application.ownerRecruiter.organisationId : null;
  }

  static async canChangeStage(userId: string, applicationId: string) {
    const application = await prisma.application.findUnique({
      where: { id: applicationId },
      include: { ownerRecruiter: true }
    });

    if (!application) return false;
    return userId === application.ownerRecruiter.id;
  }
}

export default ApplicationService;
