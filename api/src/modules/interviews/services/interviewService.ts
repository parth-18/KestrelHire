import { PrismaClient, Role } from '@prisma/client';
import logger from '../../../utils/logger';
import { NotificationService } from '../../notifications/services/notificationService';

const prisma = new PrismaClient();

export interface InterviewAssignmentResult {
  success: boolean;
  assignment?: any;
  error?: string;
}

export interface FeedbackResult {
  success: boolean;
  feedback?: any;
  error?: string;
}

export class InterviewService {
  /**
   * Assign or reassign an interviewer to an application
   * Only one active assignment at a time per application
   */
  static async assignInterviewer(
    applicationId: string,
    interviewerId: string,
    assignedBy: string,
    organisationId?: string
  ): Promise<InterviewAssignmentResult> {
    try {
      // Fetch application to verify it exists and belongs to organisation
      const application = await prisma.application.findFirst({
        where: {
          id: applicationId,
          ...(organisationId ? { organisationId } : {}),
        },
        include: {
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

      // Verify interviewer belongs to same organisation
      const interviewer = await prisma.user.findFirst({
        where: {
          id: interviewerId,
          role: Role.interviewer,
          ...(organisationId ? { organisationId } : {}),
        },
      });

      if (!interviewer) {
        return {
          success: false,
          error: 'Interviewer not found or not in your organisation',
        };
      }

      // Check if interviewer is already assigned (active)
      const existingAssignment = application.assignments.find(
        (a: any) => a.interviewerId === interviewerId
      );
      if (existingAssignment) {
        return {
          success: false,
          error: 'Interviewer is already assigned to this application',
        };
      }

      // Perform transactional assignment
      const result = await prisma.$transaction(async (tx) => {
        // 1. Deactivate any existing active assignments
        await tx.interviewAssignment.updateMany({
          where: {
            applicationId,
            isActive: true,
          },
          data: {
            isActive: false,
          },
        });

        // 2. Create new active assignment
        const assignment = await tx.interviewAssignment.create({
          data: {
            organisationId: application.organisationId,
            applicationId,
            interviewerId,
            assignedBy,
            assignedAt: new Date(),
            isActive: true,
          },
          include: {
            interviewer: {
              select: { id: true, fullName: true, email: true },
            },
          },
        });

        // 3. Create audit log
        await tx.auditLog.create({
          data: {
            organisationId: application.organisationId,
            applicationId,
            actorUserId: assignedBy,
            action: 'interviewer_assigned',
            newValue: {
              interviewerId,
              interviewerName: interviewer.fullName,
              assignedAt: new Date().toISOString(),
            },
          },
        });

        return assignment;
      });

      logger.info(`Interviewer assigned: ${interviewerId} to application ${applicationId} by ${assignedBy}`);

      // Send assignment notification email asynchronously (email failure must never break assignment)
      NotificationService.sendAssignmentNotification(
        interviewerId,
        applicationId,
        application.organisationId
      ).catch((err) => {
        logger.error('Failed to send interviewer assignment notification:', err);
      });

      return {
        success: true,
        assignment: result,
      };
    } catch (error) {
      logger.error('Assign interviewer error:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to assign interviewer',
      };
    }
  }

  /**
   * Reassign an interviewer (deactivate old, create new)
   */
  static async reassignInterviewer(
    applicationId: string,
    newInterviewerId: string,
    assignedBy: string,
    organisationId?: string
  ): Promise<InterviewAssignmentResult> {
    return this.assignInterviewer(applicationId, newInterviewerId, assignedBy, organisationId);
  }

  /**
   * Get active assignment for an application
   */
  static async getActiveAssignment(applicationId: string) {
    return await prisma.interviewAssignment.findFirst({
      where: {
        applicationId,
        isActive: true,
      },
      include: {
        interviewer: {
          select: { id: true, fullName: true, email: true },
        },
        assignedByUser: {
          select: { id: true, fullName: true },
        },
      },
    });
  }

  /**
   * Get all assignments for an application (history)
   */
  static async getAssignmentHistory(applicationId: string) {
    return await prisma.interviewAssignment.findMany({
      where: { applicationId },
      include: {
        interviewer: {
          select: { id: true, fullName: true, email: true },
        },
        assignedByUser: {
          select: { id: true, fullName: true },
        },
      },
      orderBy: { assignedAt: 'desc' },
    });
  }

  /**
   * Submit interview feedback
   * Only active assigned interviewer can submit
   * Score must be 1-5, notes must be non-empty
   */
  static async submitFeedback(
    applicationId: string,
    interviewerId: string,
    score: number,
    notes: string
  ): Promise<FeedbackResult> {
    try {
      // Validate score range
      if (!score || score < 1 || score > 5) {
        return {
          success: false,
          error: 'Score must be an integer between 1 and 5',
        };
      }

      // Validate notes
      if (!notes || notes.trim().length === 0) {
        return {
          success: false,
          error: 'Notes are required',
        };
      }

      // Verify interviewer is actively assigned to this application
      const assignment = await prisma.interviewAssignment.findFirst({
        where: {
          applicationId,
          interviewerId,
          isActive: true,
        },
        include: {
          application: true,
        },
      });

      if (!assignment) {
        return {
          success: false,
          error: 'You are not assigned to this application or assignment is not active',
        };
      }

      // Verify feedback doesn't already exist (MVP: one feedback per application per interviewer)
      const existingFeedback = await prisma.feedback.findFirst({
        where: {
          applicationId,
          interviewerId,
        },
      });

      // Perform transactional feedback submission
      const result = await prisma.$transaction(async (tx) => {
        let feedback;

        if (existingFeedback) {
          // Update existing feedback (revision)
          feedback = await tx.feedback.update({
            where: { id: existingFeedback.id },
            data: {
              score,
              notes,
              submittedAt: new Date(),
              updatedAt: new Date(),
            },
          });

          // Create audit log for revision
          await tx.auditLog.create({
            data: {
              organisationId: assignment.application.organisationId,
              applicationId,
              actorUserId: interviewerId,
              action: 'feedback_submitted',
              oldValue: {
                score: existingFeedback.score,
                notes: existingFeedback.notes,
              },
              newValue: {
                score,
                notes,
              },
              metadata: {
                type: 'revision',
                previousSubmittedAt: existingFeedback.submittedAt?.toISOString(),
              },
            },
          });
        } else {
          // Create new feedback
          feedback = await tx.feedback.create({
            data: {
              organisationId: assignment.application.organisationId,
              applicationId,
              interviewerId,
              score,
              notes,
              submittedAt: new Date(),
            },
          });

          // Create audit log for new feedback
          await tx.auditLog.create({
            data: {
              organisationId: assignment.application.organisationId,
              applicationId,
              actorUserId: interviewerId,
              action: 'feedback_submitted',
              newValue: {
                score,
                notes,
                submittedAt: new Date().toISOString(),
              },
            },
          });
        }

        return feedback;
      });

      logger.info(`Feedback submitted: application ${applicationId} by interviewer ${interviewerId}, score ${score}`);

      return {
        success: true,
        feedback: result,
      };
    } catch (error) {
      logger.error('Submit feedback error:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to submit feedback',
      };
    }
  }

  /**
   * Get feedback for an application
   */
  static async getFeedback(applicationId: string, interviewerId?: string) {
    const where: any = { applicationId };
    if (interviewerId) {
      where.interviewerId = interviewerId;
    }

    return await prisma.feedback.findMany({
      where,
      include: {
        interviewer: {
          select: { id: true, fullName: true, email: true },
        },
      },
      orderBy: { submittedAt: 'desc' },
    });
  }

  /**
   * Check if interviewer can submit feedback for an application
   */
  static async canSubmitFeedback(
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
   * Get pending feedback applications for an interviewer
   * Applications in Interview stage with active assignment but no feedback
   */
  static async getPendingFeedback(interviewerId: string, organisationId?: string) {
    const assignments = await prisma.interviewAssignment.findMany({
      where: {
        interviewerId,
        isActive: true,
        ...(organisationId ? { organisationId } : {}),
      },
      include: {
        application: {
          include: {
            candidate: true,
            job: true,
            feedbacks: true,
          },
        },
      },
    });

    // Filter: application in Interview stage AND no feedback submitted yet
    const pending = assignments.filter(
      (a: any) =>
        a.application.currentStage === 'interview' &&
        (!a.application.feedbacks || a.application.feedbacks.length === 0)
    );

    return pending;
  }
}

export default InterviewService;
