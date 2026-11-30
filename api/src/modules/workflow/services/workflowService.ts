import { PrismaClient, ApplicationStage, Role } from '@prisma/client';
import { WebhookService } from '../../webhooks/services/webhookService';
import logger from '../../../utils/logger';

const prisma = new PrismaClient();

// Allowed stage transitions per PRD
const ALLOWED_TRANSITIONS: Record<ApplicationStage, ApplicationStage[]> = {
  [ApplicationStage.applied]: [
    ApplicationStage.screening,
    ApplicationStage.rejected,
    ApplicationStage.withdrawn,
  ],
  [ApplicationStage.screening]: [
    ApplicationStage.interview,
    ApplicationStage.rejected,
    ApplicationStage.withdrawn,
  ],
  [ApplicationStage.interview]: [
    ApplicationStage.offer,
    ApplicationStage.rejected,
    ApplicationStage.withdrawn,
  ],
  [ApplicationStage.offer]: [
    ApplicationStage.hired,
    ApplicationStage.rejected,
    ApplicationStage.withdrawn,
  ],
  [ApplicationStage.hired]: [],
  [ApplicationStage.rejected]: [],
  [ApplicationStage.withdrawn]: [],
};

// Terminal stages
const TERMINAL_STAGES: ApplicationStage[] = [
  ApplicationStage.hired,
  ApplicationStage.rejected,
  ApplicationStage.withdrawn,
];

export interface StageTransitionResult {
  success: boolean;
  application?: any;
  error?: string;
  stageHistory?: any;
  auditLog?: any;
}

export class WorkflowService {
  /**
   * Validate if a stage transition is allowed
   */
  static validateTransition(
    currentStage: ApplicationStage,
    newStage: ApplicationStage
  ): { valid: boolean; error?: string } {
    // Check if current stage is terminal
    if (TERMINAL_STAGES.includes(currentStage)) {
      return {
        valid: false,
        error: `Cannot transition from terminal stage: ${currentStage}`,
      };
    }

    // Check if new stage is the same as current
    if (currentStage === newStage) {
      return {
        valid: false,
        error: `Application is already in stage: ${newStage}`,
      };
    }

    // Check if transition is in allowed list
    const allowed = ALLOWED_TRANSITIONS[currentStage];
    if (!allowed || !allowed.includes(newStage)) {
      return {
        valid: false,
        error: `Invalid transition from ${currentStage} to ${newStage}`,
      };
    }

    return { valid: true };
  }

  /**
   * Check if feedback exists for an application
   */
  static async feedbackExists(
    applicationId: string,
    interviewerId?: string
  ): Promise<boolean> {
    const where: any = { applicationId };
    if (interviewerId) {
      where.interviewerId = interviewerId;
    }

    const feedback = await prisma.feedback.findFirst({ where });
    return !!feedback;
  }

  /**
   * Check if interviewer is actively assigned to an application
   */
  static async isInterviewerAssigned(
    applicationId: string,
    interviewerId: string
  ): Promise<boolean> {
    const assignment = await prisma.interviewAssignment.findFirst({
      where: {
        applicationId,
        interviewerId,
        isActive: true,
      },
    });
    return !!assignment;
  }

  /**
   * Perform a stage transition with full audit trail
   * All operations (stage update, history, audit) are transactional
   */
  static async transitionStage(
    applicationId: string,
    newStage: ApplicationStage,
    changedBy: string,
    reason?: string,
    organisationId?: string
  ): Promise<StageTransitionResult> {
    try {
      // Fetch current application
      const application = await prisma.application.findFirst({
        where: {
          id: applicationId,
          ...(organisationId ? { organisationId } : {}),
        },
        include: {
          ownerRecruiter: true,
          feedbacks: true,
          assignments: {
            where: { isActive: true },
          },
        },
      });

      if (!application) {
        return {
          success: false,
          error: 'Application not found',
        };
      }

      const currentStage = application.currentStage;

      // Validate transition
      const validation = this.validateTransition(currentStage, newStage);
      if (!validation.valid) {
        return {
          success: false,
          error: validation.error,
        };
      }

      // Special rule: Offer stage requires submitted interview feedback
      if (newStage === ApplicationStage.offer) {
        const hasFeedback = await this.feedbackExists(applicationId);
        if (!hasFeedback) {
          return {
            success: false,
            error: 'Cannot transition to Offer without submitted interview feedback',
          };
        }
      }

      // Special rule: Interview stage requires active interviewer assignment
      if (newStage === ApplicationStage.interview) {
        const hasAssignment = await this.isInterviewerAssigned(
          applicationId,
          changedBy
        );
        // Also check if any interviewer is assigned (not just the changedBy user)
        const anyAssignment = application.assignments.length > 0;
        if (!anyAssignment) {
          return {
            success: false,
            error: 'Cannot transition to Interview without an active interviewer assignment',
          };
        }
      }

      // Special rule: Rejection requires a non-empty reason
      if (newStage === ApplicationStage.rejected && !reason) {
        return {
          success: false,
          error: 'Rejection requires a reason',
        };
      }

      // Perform transactional update
      const result = await prisma.$transaction(async (tx) => {
        // 1. Update application stage
        const updatedApplication = await tx.application.update({
          where: { id: applicationId },
          data: {
            currentStage: newStage,
            stageChangedAt: new Date(),
            updatedAt: new Date(),
            ...(newStage === ApplicationStage.rejected && { rejectionReason: reason }),
          },
          include: {
            candidate: true,
            job: true,
            ownerRecruiter: true,
          },
        });

        // 2. Create stage history record
        const stageHistory = await tx.applicationStageHistory.create({
          data: {
            organisationId: application.organisationId,
            applicationId,
            previousStage: currentStage,
            newStage,
            changedBy,
            reason,
          },
        });

        // 3. Create audit log
        const auditLog = await tx.auditLog.create({
          data: {
            organisationId: application.organisationId,
            applicationId,
            actorUserId: changedBy,
            action: 'stage_changed',
            oldValue: {
              stage: currentStage,
            },
            newValue: {
              stage: newStage,
              reason: reason || null,
            },
            metadata: {
              changedBy,
              timestamp: new Date().toISOString(),
            },
          },
        });

        // 4. If hired, emit hired audit event
        if (newStage === ApplicationStage.hired) {
          await tx.auditLog.create({
            data: {
              organisationId: application.organisationId,
              applicationId,
              actorUserId: changedBy,
              action: 'application_hired',
              newValue: {
                stage: ApplicationStage.hired,
                hiredAt: new Date().toISOString(),
              },
            },
          });
        }

        return { updatedApplication, stageHistory, auditLog };
      });

      const eventTimestamp = new Date();

      // Emit webhook events asynchronously (webhook failures must never block or roll back stage changes)
      WebhookService.emitEvent(application.organisationId, {
        event: 'application.stage_changed',
        applicationId,
        jobId: result.updatedApplication.jobId,
        previousStage: currentStage,
        currentStage: newStage,
        timestamp: eventTimestamp,
      }).catch((err) => {
        logger.error('Failed to emit application.stage_changed webhook:', err);
      });

      if (newStage === ApplicationStage.hired) {
        WebhookService.emitEvent(application.organisationId, {
          event: 'application.hired',
          applicationId,
          jobId: result.updatedApplication.jobId,
          previousStage: currentStage,
          currentStage: newStage,
          timestamp: eventTimestamp,
        }).catch((err) => {
          logger.error('Failed to emit application.hired webhook:', err);
        });
      }

      return {
        success: true,
        application: result.updatedApplication,
        stageHistory: result.stageHistory,
        auditLog: result.auditLog,
      };
    } catch (error) {
      console.error('Stage transition error:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Stage transition failed',
      };
    }
  }

  /**
   * Reject an application with reason
   */
  static async rejectApplication(
    applicationId: string,
    reason: string,
    changedBy: string,
    organisationId?: string
  ): Promise<StageTransitionResult> {
    return this.transitionStage(
      applicationId,
      ApplicationStage.rejected,
      changedBy,
      reason,
      organisationId
    );
  }

  /**
   * Withdraw an application
   */
  static async withdrawApplication(
    applicationId: string,
    changedBy: string,
    organisationId?: string
  ): Promise<StageTransitionResult> {
    return this.transitionStage(
      applicationId,
      ApplicationStage.withdrawn,
      changedBy,
      undefined,
      organisationId
    );
  }

  /**
   * Hire an application (transition to hired)
   */
  static async hireApplication(
    applicationId: string,
    changedBy: string,
    organisationId?: string
  ): Promise<StageTransitionResult> {
    return this.transitionStage(
      applicationId,
      ApplicationStage.hired,
      changedBy,
      undefined,
      organisationId
    );
  }

  /**
   * Get allowed transitions for a given stage
   */
  static getAllowedTransitions(
    currentStage: ApplicationStage
  ): ApplicationStage[] {
    return ALLOWED_TRANSITIONS[currentStage] || [];
  }

  /**
   * Check if a stage is terminal
   */
  static isTerminalStage(stage: ApplicationStage): boolean {
    return TERMINAL_STAGES.includes(stage);
  }
}

export default WorkflowService;
