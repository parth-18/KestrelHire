import { Request, Response } from 'express';
import { GovernmentIdService, GovernmentIdResult } from '../services/governmentIdService';
import logger from '../../../utils/logger';

export class GovernmentIdController {
  static async recordGovernmentId(req: Request, res: Response) {
    try {
      const { applicationId } = req.params;
      const { governmentId } = req.body;
      const userId = req.user?.id;
      const userRole = req.user?.role;
      const { organisationId } = req as any;

      if (!userId) {
        return res.status(401).json({ error: 'Authentication required' });
      }

      if (!governmentId || governmentId.trim().length === 0) {
        return res.status(400).json({ error: 'Government ID is required' });
      }

      const result: GovernmentIdResult = await GovernmentIdService.recordGovernmentId(
        applicationId,
        governmentId,
        userId,
        userRole,
        organisationId
      );

      if (!result.success) {
        const statusCode = result.error?.includes('not found') ? 404 :
                           result.error?.includes('denied') || result.error?.includes('Offer stage') ? 403 :
                           400;
        return res.status(statusCode).json({ error: result.error });
      }

      logger.info(`Government ID recorded: application ${applicationId} by ${userId}`);

      res.status(200).json({
        message: 'Government ID recorded successfully',
        maskedId: result.maskedId,
      });
    } catch (error) {
      logger.error('Record government ID error:', error);
      res.status(500).json({ error: 'Failed to record government ID' });
    }
  }

  static async getGovernmentId(req: Request, res: Response) {
    try {
      const { applicationId } = req.params;
      const userId = req.user?.id;
      const userRole = req.user?.role;
      const { organisationId } = req as any;
      const { decrypt } = req.query;

      if (!userId) {
        return res.status(401).json({ error: 'Authentication required' });
      }

      const result: GovernmentIdResult = await GovernmentIdService.getGovernmentId(
        applicationId,
        userId,
        userRole,
        organisationId,
        decrypt === 'true'
      );

      if (!result.success) {
        const statusCode = result.error?.includes('not found') ? 404 :
                           result.error?.includes('denied') ? 403 :
                           400;
        return res.status(statusCode).json({ error: result.error });
      }

      // Never return plaintext government ID in API response
      // Return only masked value
      res.status(200).json({
        hasGovernmentId: !!result.maskedId,
        maskedId: result.maskedId,
        message: result.maskedId ? 'Government ID is available' : 'No government ID recorded',
      });
    } catch (error) {
      logger.error('Get government ID error:', error);
      res.status(500).json({ error: 'Failed to get government ID' });
    }
  }

  static async updateGovernmentId(req: Request, res: Response) {
    try {
      const { applicationId } = req.params;
      const { governmentId } = req.body;
      const userId = req.user?.id;
      const userRole = req.user?.role;
      const { organisationId } = req as any;

      if (!userId) {
        return res.status(401).json({ error: 'Authentication required' });
      }

      if (!governmentId || governmentId.trim().length === 0) {
        return res.status(400).json({ error: 'Government ID is required' });
      }

      const result: GovernmentIdResult = await GovernmentIdService.updateGovernmentId(
        applicationId,
        governmentId,
        userId,
        userRole,
        organisationId
      );

      if (!result.success) {
        const statusCode = result.error?.includes('not found') ? 404 :
                           result.error?.includes('denied') || result.error?.includes('Offer stage') ? 403 :
                           400;
        return res.status(statusCode).json({ error: result.error });
      }

      logger.info(`Government ID updated: application ${applicationId} by ${userId}`);

      res.status(200).json({
        message: 'Government ID updated successfully',
        maskedId: result.maskedId,
      });
    } catch (error) {
      logger.error('Update government ID error:', error);
      res.status(500).json({ error: 'Failed to update government ID' });
    }
  }

  static async canAccessGovernmentId(req: Request, res: Response) {
    try {
      const { applicationId } = req.params;
      const userId = req.user?.id;
      const userRole = req.user?.role;
      const { organisationId } = req as any;

      if (!userId) {
        return res.status(401).json({ error: 'Authentication required' });
      }

      const canAccess = await GovernmentIdService.canAccessGovernmentId(
        applicationId,
        userId,
        userRole,
        organisationId
      );

      res.status(200).json({ canAccess });
    } catch (error) {
      logger.error('Check government ID access error:', error);
      res.status(500).json({ error: 'Failed to check access' });
    }
  }
}

export default GovernmentIdController;
