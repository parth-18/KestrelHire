import { Request, Response } from 'express';
import { ResumeService } from '../services/resumeService';
import logger from '../../../utils/logger';

export class ResumesController {
  static async uploadResume(req: Request, res: Response) {
    try {
      const { applicationId } = req.params;

      if (!req.file) {
        return res.status(400).json({ error: 'Resume file is required' });
      }

      const result = await ResumeService.uploadResume(
        applicationId,
        req.file.buffer,
        req.file.originalname,
        req.file.mimetype
      );

      logger.info(`Resume uploaded for application: ${applicationId}`);
      res.status(201).json({
        candidateId: result.candidateId,
        storageKey: result.storageKey,
        processingStatus: result.processingStatus,
        message: 'Resume uploaded and processing started',
      });
    } catch (error) {
      logger.error('Upload resume error:', error);
      res.status(400).json({ error: error instanceof Error ? error.message : 'Failed to upload resume' });
    }
  }

  static async getResumeStatus(req: Request, res: Response) {
    try {
      const { applicationId } = req.params;

      // Get candidate from application
      const { PrismaClient } = require('@prisma/client');
      const prisma = new PrismaClient();

      const application = await prisma.application.findUnique({
        where: { id: applicationId },
        select: { candidateId: true },
      });

      if (!application) {
        return res.status(404).json({ error: 'Application not found' });
      }

      const status = await ResumeService.getResumeStatus(application.candidateId);
      res.status(200).json(status);
    } catch (error) {
      logger.error('Get resume status error:', error);
      res.status(500).json({ error: 'Failed to get resume status' });
    }
  }

  static async getResumeFile(req: Request, res: Response) {
    try {
      const { applicationId } = req.params;

      const { PrismaClient } = require('@prisma/client');
      const prisma = new PrismaClient();

      const application = await prisma.application.findUnique({
        where: { id: applicationId },
        select: { candidateId: true },
      });

      if (!application) {
        return res.status(404).json({ error: 'Application not found' });
      }

      const fileData = await ResumeService.getResumeFile(application.candidateId);

      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `inline; filename="${fileData.filename}"`);
      res.send(fileData.buffer);
    } catch (error) {
      logger.error('Get resume file error:', error);
      res.status(404).json({ error: 'Resume file not found' });
    }
  }

  static async reprocessResume(req: Request, res: Response) {
    try {
      const { applicationId } = req.params;

      const { PrismaClient } = require('@prisma/client');
      const prisma = new PrismaClient();

      const application = await prisma.application.findUnique({
        where: { id: applicationId },
        select: { candidateId: true },
      });

      if (!application) {
        return res.status(404).json({ error: 'Application not found' });
      }

      const status = await ResumeService.reprocessResume(application.candidateId);
      res.status(200).json({
        ...status,
        message: 'Resume reprocessing started',
      });
    } catch (error) {
      logger.error('Reprocess resume error:', error);
      res.status(400).json({ error: error instanceof Error ? error.message : 'Failed to reprocess resume' });
    }
  }

  static async correctExtractionValues(req: Request, res: Response) {
    try {
      const { applicationId } = req.params;
      const { fullName, email, phone, skills, jobFamily } = req.body;

      const { PrismaClient } = require('@prisma/client');
      const prisma = new PrismaClient();

      const application = await prisma.application.findUnique({
        where: { id: applicationId },
        select: { candidateId: true },
      });

      if (!application) {
        return res.status(404).json({ error: 'Application not found' });
      }

      const updated = await ResumeService.correctExtractedValues(
        application.candidateId,
        { fullName, email, phone, skills, jobFamily }
      );

      res.status(200).json(updated);
    } catch (error) {
      logger.error('Correct extraction values error:', error);
      res.status(500).json({ error: 'Failed to correct extraction values' });
    }
  }
}

export default ResumesController;
