import { Request, Response } from 'express';
import { WorkflowService, StageTransitionResult } from '../services/workflowService';
import { ApplicationStage } from '@prisma/client';
import logger from '../../../utils/logger';

export class WorkflowController {
  static async changeStage(req: Request, res: Response) {
    try {
      const { applicationId } = req.params;
      const { newStage, reason } = req.body;
      const userId = req.user?.id;
      const { organisationId } = req as any;

      if (!userId) {
        return res.status(401).json({ error: 'Authentication required' });
      }

      if (!newStage) {
        return res.status(400).json({ error: 'newStage is required' });
      }

      // Validate newStage is a valid ApplicationStage
      const validStages = Object.values(ApplicationStage);
      if (!validStages.includes(newStage as ApplicationStage)) {
        return res.status(400).json({ error: 'Invalid stage value' });
      }

      const result: StageTransitionResult = await WorkflowService.transitionStage(
        applicationId,
        newStage as ApplicationStage,
        userId,
        reason,
        organisationId
      );

      if (!result.success) {
        const statusCode = result.error?.includes('not found') ? 404 :
                           result.error?.includes('permission') || result.error?.includes('denied') ? 403 :
                           400;
        return res.status(statusCode).json({ error: result.error });
      }

      logger.info(`Stage transition: ${applicationId} → ${newStage} by ${userId}`);

      res.status(200).json({
        application: result.application,
        stageHistory: result.stageHistory,
        auditLog: result.auditLog,
        message: `Application stage changed to ${newStage}`,
      });
    } catch (error) {
      logger.error('Change stage error:', error);
      res.status(500).json({ error: 'Failed to change application stage' });
    }
  }

  static async rejectApplication(req: Request, res: Response) {
    try {
      const { applicationId } = req.params;
      const { reason } = req.body;
      const userId = req.user?.id;
      const { organisationId } = req as any;

      if (!userId) {
        return res.status(401).json({ error: 'Authentication required' });
      }

      if (!reason || reason.trim().length === 0) {
        return res.status(400).json({ error: 'Rejection reason is required' });
      }

      const result = await WorkflowService.rejectApplication(
        applicationId,
        reason,
        userId,
        organisationId
      );

      if (!result.success) {
        const statusCode = result.error?.includes('not found') ? 404 :
                           result.error?.includes('permission') ? 403 :
                           400;
        return res.status(statusCode).json({ error: result.error });
      }

      logger.info(`Application rejected: ${applicationId} by ${userId}`);

      res.status(200).json({
        application: result.application,
        stageHistory: result.stageHistory,
        auditLog: result.auditLog,
        message: 'Application rejected',
      });
    } catch (error) {
      logger.error('Reject application error:', error);
      res.status(500).json({ error: 'Failed to reject application' });
    }
  }

  static async withdrawApplication(req: Request, res: Response) {
    try {
      const { applicationId } = req.params;
      const userId = req.user?.id;
      const { organisationId } = req as any;

      if (!userId) {
        return res.status(401).json({ error: 'Authentication required' });
      }

      const result = await WorkflowService.withdrawApplication(
        applicationId,
        userId,
        organisationId
      );

      if (!result.success) {
        const statusCode = result.error?.includes('not found') ? 404 :
                           result.error?.includes('permission') ? 403 :
                           400;
        return res.status(statusCode).json({ error: result.error });
      }

      logger.info(`Application withdrawn: ${applicationId} by ${userId}`);

      res.status(200).json({
        application: result.application,
        stageHistory: result.stageHistory,
        auditLog: result.auditLog,
        message: 'Application withdrawn',
      });
    } catch (error) {
      logger.error('Withdraw application error:', error);
      res.status(500).json({ error: 'Failed to withdraw application' });
    }
  }

  static async hireApplication(req: Request, res: Response) {
    try {
      const { applicationId } = req.params;
      const userId = req.user?.id;
      const { organisationId } = req as any;

      if (!userId) {
        return res.status(401).json({ error: 'Authentication required' });
      }

      const result = await WorkflowService.hireApplication(
        applicationId,
        userId,
        organisationId
      );

      if (!result.success) {
        const statusCode = result.error?.includes('not found') ? 404 :
                           result.error?.includes('permission') ? 403 :
                           400;
        return res.status(statusCode).json({ error: result.error });
      }

      logger.info(`Application hired: ${applicationId} by ${userId}`);

      res.status(200).json({
        application: result.application,
        stageHistory: result.stageHistory,
        auditLog: result.auditLog,
        message: 'Application hired',
      });
    } catch (error) {
      logger.error('Hire application error:', error);
      res.status(500).json({ error: 'Failed to hire application' });
    }
  }

  static async getAllowedTransitions(req: Request, res: Response) {
    try {
      const { applicationId } = req.params;
      const { organisationId } = req as any;

      const { PrismaClient } = require('@prisma/client');
      const prisma = new PrismaClient();

      const application = await prisma.application.findFirst({
        where: {
          id: applicationId,
          ...(organisationId ? { organisationId } : {}),
        },
        select: { currentStage: true },
      });

      if (!application) {
        return res.status(404).json({ error: 'Application not found' });
      }

      const allowed = WorkflowService.getAllowedTransitions(application.currentStage);
      const isTerminal = WorkflowService.isTerminalStage(application.currentStage);

      res.status(200).json({
        currentStage: application.currentStage,
        allowedTransitions: allowed,
        isTerminal,
      });
    } catch (error) {
      logger.error('Get allowed transitions error:', error);
      res.status(500).json({ error: 'Failed to get allowed transitions' });
    }
  }
}

export default WorkflowController;
