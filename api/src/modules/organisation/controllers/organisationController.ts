import { Request, Response } from 'express';
import { PrismaClient } from '@prisma/client';
import logger from '../../../utils/logger';

const prisma = new PrismaClient();

export class OrganisationController {
  static async getSettings(req: Request, res: Response) {
    try {
      const { userId } = req.user || { userId: '' };
      
      // Determine which organisation this user belongs to
      const userOrganisations = await prisma.user.findUnique({
        where: { id: userId },
        include: { organisation: true }
      });

      if (!userOrganisations?.organisation) {
        return res.status(404).json({ error: 'Organisation not found' });
      }

      res.status(200).json({
        organisation: userOrganisations.organisation,
        role: userOrganisations.role
      });
    } catch (error) {
      logger.error('Get organisation settings error:', error);
      res.status(500).json({ error: 'Failed to fetch organisation settings' });
    }
  }

  static async updateSettings(req: Request, res: Response) {
    try {
      const { userId } = req.user || { userId: '' };
      const { timezone, staleThresholdDays } = req.body;

      // Update organisation settings
      const updatedOrganisation = await prisma.organisation.update({
        where: { 
          id: userId 
        },
        data: {
          timezone: timezone || undefined,
          staleThresholdDays: staleThresholdDays || undefined
        }
      });

      logger.info(`Organisation settings updated: ${updatedOrganisation.id}`);
      res.status(200).json(updatedOrganisation);
    } catch (error) {
      logger.error('Update organisation settings error:', error);
      res.status(500).json({ error: 'Failed to update organisation settings' });
    }
  }
}

export default OrganisationController;
