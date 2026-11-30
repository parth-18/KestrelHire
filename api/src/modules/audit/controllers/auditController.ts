import { Request, Response } from 'express';
import { AuditService } from '../services/auditService';
import logger from '../../../utils/logger';

export class AuditController {
  static async getApplicationAuditLogs(req: Request, res: Response) {
    try {
      const { applicationId } = req.params;
      const { organisationId } = req as any;

      const logs = await AuditService.getApplicationAuditLogs(
        applicationId,
        organisationId
      );

      res.status(200).json(logs);
    } catch (error) {
      logger.error('Get application audit logs error:', error);
      res.status(500).json({ error: 'Failed to get audit logs' });
    }
  }

  static async getOrganisationAuditLogs(req: Request, res: Response) {
    try {
      const { organisationId } = req as any;
      const { page = 1, limit = 50, action, actorUserId, dateFrom, dateTo } = req.query;

      const filters: any = {};
      if (action) filters.action = action as string;
      if (actorUserId) filters.actorUserId = actorUserId as string;
      if (dateFrom) filters.dateFrom = new Date(dateFrom as string);
      if (dateTo) filters.dateTo = new Date(dateTo as string);

      const result = await AuditService.getOrganisationAuditLogs(
        organisationId,
        parseInt(page as string),
        parseInt(limit as string),
        filters
      );

      res.status(200).json(result);
    } catch (error) {
      logger.error('Get organisation audit logs error:', error);
      res.status(500).json({ error: 'Failed to get audit logs' });
    }
  }

  static async getAuditActions(req: Request, res: Response) {
    try {
      const actions = await AuditService.getAuditActions();
      res.status(200).json(actions);
    } catch (error) {
      logger.error('Get audit actions error:', error);
      res.status(500).json({ error: 'Failed to get audit actions' });
    }
  }
}

export default AuditController;
