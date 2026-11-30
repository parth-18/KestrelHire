import { Request, Response } from 'express';
import { InterviewService, InterviewAssignmentResult, FeedbackResult } from '../services/interviewService';
import logger from '../../../utils/logger';

export class InterviewController {
  /**
   * Assign an interviewer to an application
   */
  static async assignInterviewer(req: Request, res: Response) {
    try {
      const { applicationId } = req.params;
      const { interviewerId } = req.body;
      const userId = req.user?.id;
      const { organisationId } = req as any;

      if (!userId) {
        return res.status(401).json({ error: 'Authentication required' });
      }

      if (!interviewerId) {
        return res.status(400).json({ error: 'interviewerId is required' });
      }

      const result: InterviewAssignmentResult = await InterviewService.assignInterviewer(
        applicationId,
        interviewerId,
        userId,
        organisationId
      );

      if (!result.success) {
        const statusCode = result.error?.includes('not found') ? 404 :
                           result.error?.includes('permission') ? 403 :
                           400;
        return res.status(statusCode).json({ error: result.error });
      }

      logger.info(`Interviewer assigned: ${interviewerId} → application ${applicationId}`);

      res.status(200).json({
        assignment: result.assignment,
        message: 'Interviewer assigned successfully',
      });
    } catch (error) {
      logger.error('Assign interviewer error:', error);
      res.status(500).json({ error: 'Failed to assign interviewer' });
    }
  }

  /**
   * Reassign an interviewer to an application
   */
  static async reassignInterviewer(req: Request, res: Response) {
    try {
      const { applicationId } = req.params;
      const { interviewerId } = req.body;
      const userId = req.user?.id;
      const { organisationId } = req as any;

      if (!userId) {
        return res.status(401).json({ error: 'Authentication required' });
      }

      if (!interviewerId) {
        return res.status(400).json({ error: 'interviewerId is required' });
      }

      const result: InterviewAssignmentResult = await InterviewService.reassignInterviewer(
        applicationId,
        interviewerId,
        userId,
        organisationId
      );

      if (!result.success) {
        const statusCode = result.error?.includes('not found') ? 404 :
                           result.error?.includes('permission') ? 403 :
                           400;
        return res.status(statusCode).json({ error: result.error });
      }

      logger.info(`Interviewer reassigned: ${interviewerId} → application ${applicationId}`);

      res.status(200).json({
        assignment: result.assignment,
        message: 'Interviewer reassigned successfully',
      });
    } catch (error) {
      logger.error('Reassign interviewer error:', error);
      res.status(500).json({ error: 'Failed to reassign interviewer' });
    }
  }

  /**
   * Get active assignment for an application
   */
  static async getAssignment(req: Request, res: Response) {
    try {
      const { applicationId } = req.params;

      const assignment = await InterviewService.getActiveAssignment(applicationId);

      if (!assignment) {
        return res.status(404).json({ error: 'No active assignment found' });
      }

      res.status(200).json(assignment);
    } catch (error) {
      logger.error('Get assignment error:', error);
      res.status(500).json({ error: 'Failed to get assignment' });
    }
  }

  /**
   * Get assignment history for an application
   */
  static async getAssignmentHistory(req: Request, res: Response) {
    try {
      const { applicationId } = req.params;

      const history = await InterviewService.getAssignmentHistory(applicationId);

      res.status(200).json(history);
    } catch (error) {
      logger.error('Get assignment history error:', error);
      res.status(500).json({ error: 'Failed to get assignment history' });
    }
  }

  /**
   * Submit interview feedback
   */
  static async submitFeedback(req: Request, res: Response) {
    try {
      const { applicationId } = req.params;
      const { score, notes } = req.body;
      const interviewerId = req.user?.id;

      if (!interviewerId) {
        return res.status(401).json({ error: 'Authentication required' });
      }

      if (!score || score < 1 || score > 5) {
        return res.status(400).json({ error: 'Score must be an integer between 1 and 5' });
      }

      if (!notes || notes.trim().length === 0) {
        return res.status(400).json({ error: 'Notes are required' });
      }

      const result: FeedbackResult = await InterviewService.submitFeedback(
        applicationId,
        interviewerId,
        score,
        notes
      );

      if (!result.success) {
        const statusCode = result.error?.includes('not found') || result.error?.includes('assigned') ? 403 :
                           400;
        return res.status(statusCode).json({ error: result.error });
      }

      logger.info(`Feedback submitted: application ${applicationId} by ${interviewerId}, score ${score}`);

      res.status(200).json({
        feedback: result.feedback,
        message: 'Feedback submitted successfully',
      });
    } catch (error) {
      logger.error('Submit feedback error:', error);
      res.status(500).json({ error: 'Failed to submit feedback' });
    }
  }

  /**
   * Get feedback for an application
   */
  static async getFeedback(req: Request, res: Response) {
    try {
      const { applicationId } = req.params;

      const feedback = await InterviewService.getFeedback(applicationId);

      res.status(200).json(feedback);
    } catch (error) {
      logger.error('Get feedback error:', error);
      res.status(500).json({ error: 'Failed to get feedback' });
    }
  }

  /**
   * Get pending feedback applications for the authenticated interviewer
   */
  static async getPendingFeedback(req: Request, res: Response) {
    try {
      const interviewerId = req.user?.id;
      const { organisationId } = req as any;

      if (!interviewerId) {
        return res.status(401).json({ error: 'Authentication required' });
      }

      const pending = await InterviewService.getPendingFeedback(interviewerId, organisationId);

      res.status(200).json(pending);
    } catch (error) {
      logger.error('Get pending feedback error:', error);
      res.status(500).json({ error: 'Failed to get pending feedback' });
    }
  }

  /**
   * Check if interviewer can submit feedback for an application
   */
  static async canSubmitFeedback(req: Request, res: Response) {
    try {
      const { applicationId } = req.params;
      const interviewerId = req.user?.id;

      if (!interviewerId) {
        return res.status(401).json({ error: 'Authentication required' });
      }

      const canSubmit = await InterviewService.canSubmitFeedback(applicationId, interviewerId);

      res.status(200).json({ canSubmit });
    } catch (error) {
      logger.error('Can submit feedback error:', error);
      res.status(500).json({ error: 'Failed to check feedback permission' });
    }
  }
}

export default InterviewController;
