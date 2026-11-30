import { Request, Response } from 'express';
import { DashboardService } from '../services/dashboardService';
import logger from '../../../utils/logger';

export class DashboardController {
  static async getSummary(req: Request, res: Response) {
    try {
      const { organisationId, userRole } = req as any;
      const userId = req.user!.id;
      const { dateFrom, dateTo } = req.query;

      const parsedDateFrom = dateFrom ? new Date(dateFrom as string) : undefined;
      const parsedDateTo = dateTo ? new Date(dateTo as string) : undefined;

      const summary = await DashboardService.getDashboardSummary(
        organisationId,
        userRole,
        userId,
        parsedDateFrom,
        parsedDateTo
      );

      res.status(200).json(summary);
    } catch (error) {
      logger.error('Get dashboard summary error:', error);
      res.status(500).json({ error: 'Failed to get dashboard summary' });
    }
  }

  static async getStages(req: Request, res: Response) {
    try {
      const { organisationId, userRole } = req as any;
      const userId = req.user!.id;
      const { dateFrom, dateTo } = req.query;

      const parsedDateFrom = dateFrom ? new Date(dateFrom as string) : undefined;
      const parsedDateTo = dateTo ? new Date(dateTo as string) : undefined;

      const stages = await DashboardService.getStageCounts(
        organisationId,
        userRole,
        userId,
        parsedDateFrom,
        parsedDateTo
      );

      res.status(200).json(stages);
    } catch (error) {
      logger.error('Get dashboard stages error:', error);
      res.status(500).json({ error: 'Failed to get dashboard stages' });
    }
  }

  static async getStageDuration(req: Request, res: Response) {
    try {
      const { organisationId, userRole } = req as any;
      const userId = req.user!.id;
      const { dateFrom, dateTo } = req.query;

      const parsedDateFrom = dateFrom ? new Date(dateFrom as string) : undefined;
      const parsedDateTo = dateTo ? new Date(dateTo as string) : undefined;

      const durations = await DashboardService.getAverageStageDuration(
        organisationId,
        userRole,
        userId,
        parsedDateFrom,
        parsedDateTo
      );

      res.status(200).json(durations);
    } catch (error) {
      logger.error('Get dashboard stage duration error:', error);
      res.status(500).json({ error: 'Failed to get stage duration' });
    }
  }

  static async getStale(req: Request, res: Response) {
    try {
      const { organisationId, userRole } = req as any;
      const userId = req.user!.id;

      const count = await DashboardService.getStaleCount(
        organisationId,
        userRole,
        userId
      );

      res.status(200).json({ staleCount: count });
    } catch (error) {
      logger.error('Get dashboard stale error:', error);
      res.status(500).json({ error: 'Failed to get stale count' });
    }
  }

  static async getFeedback(req: Request, res: Response) {
    try {
      const { organisationId, userRole } = req as any;
      const userId = req.user!.id;

      const pending = await DashboardService.getPendingFeedback(
        organisationId,
        userRole,
        userId
      );

      res.status(200).json(pending);
    } catch (error) {
      logger.error('Get dashboard feedback error:', error);
      res.status(500).json({ error: 'Failed to get pending feedback' });
    }
  }
}

export default DashboardController;
