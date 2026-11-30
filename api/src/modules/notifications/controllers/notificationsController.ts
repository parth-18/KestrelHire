import { Request, Response } from 'express';
import { NotificationService } from '../services/notificationService';
import logger from '../../../utils/logger';

export class NotificationsController {
  static async getUserNotifications(req: Request, res: Response) {
    try {
      const userId = req.user?.id;
      const { page = 1, limit = 50 } = req.query;

      if (!userId) {
        return res.status(401).json({ error: 'Authentication required' });
      }

      const result = await NotificationService.getUserNotifications(
        userId,
        parseInt(page as string),
        parseInt(limit as string)
      );

      res.status(200).json(result);
    } catch (error) {
      logger.error('Get user notifications error:', error);
      res.status(500).json({ error: 'Failed to fetch notifications' });
    }
  }

  static async triggerSummaryEmails(req: Request, res: Response) {
    try {
      const { organisationId } = req as any;
      const userId = req.user?.id;
      const { summaryType } = req.body;

      if (!userId) {
        return res.status(401).json({ error: 'Authentication required' });
      }

      if (!summaryType || !['interviewer', 'recruiter', 'all'].includes(summaryType)) {
        return res.status(400).json({ error: 'summaryType must be interviewer, recruiter, or all' });
      }

      const result = await NotificationService.triggerSummaryEmails(
        organisationId,
        userId,
        summaryType as 'interviewer' | 'recruiter' | 'all'
      );

      if (!result.success) {
        return res.status(500).json({ error: result.error });
      }

      res.status(200).json(result);
    } catch (error) {
      logger.error('Trigger summary emails error:', error);
      res.status(500).json({ error: 'Failed to trigger summary emails' });
    }
  }
}

export default NotificationsController;
