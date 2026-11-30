import { Request, Response } from 'express';
import { OrganisationSettingsService, OrganisationSettingsResult } from '../services/organisationSettingsService';
import logger from '../../../utils/logger';

export class OrganisationSettingsController {
  static async getSettings(req: Request, res: Response) {
    try {
      const { organisationId } = req as any;

      const result: OrganisationSettingsResult = await OrganisationSettingsService.getSettings(organisationId);

      if (!result.success) {
        const statusCode = result.error?.includes('not found') ? 404 : 500;
        return res.status(statusCode).json({ error: result.error });
      }

      res.status(200).json(result.settings);
    } catch (error) {
      logger.error('Get organisation settings error:', error);
      res.status(500).json({ error: 'Failed to get organisation settings' });
    }
  }

  static async updateSettings(req: Request, res: Response) {
    try {
      const { organisationId } = req as any;
      const userId = req.user?.id;
      const { timezone, staleThresholdDays } = req.body;

      if (!userId) {
        return res.status(401).json({ error: 'Authentication required' });
      }

      const result: OrganisationSettingsResult = await OrganisationSettingsService.updateSettings(
        organisationId,
        {
          ...(timezone !== undefined && { timezone }),
          ...(staleThresholdDays !== undefined && { staleThresholdDays: parseInt(staleThresholdDays, 10) }),
        },
        userId
      );

      if (!result.success) {
        const statusCode = result.error?.includes('not found') ? 404 : 400;
        return res.status(statusCode).json({ error: result.error });
      }

      logger.info(`Organisation settings updated: ${organisationId} by ${userId}`);

      res.status(200).json({
        message: 'Organisation settings updated successfully',
        settings: result.settings,
      });
    } catch (error) {
      logger.error('Update organisation settings error:', error);
      res.status(500).json({ error: 'Failed to update organisation settings' });
    }
  }
}

export default OrganisationSettingsController;
