import { Request, Response } from 'express';
import { PrismaClient } from '@prisma/client';
import logger from '../../../utils/logger';

const prisma = new PrismaClient();

export class CandidatesController {
  static async getCandidates(req: Request, res: Response) {
    try {
      const { organisationId } = req as any;
      const { search, page = 1, limit = 20 } = req.query;

      const where: any = {
        organisationId,
      };

      if (search) {
        where.OR = [
          { fullName: { contains: search as string } },
          { email: { contains: search as string } },
          { phone: { contains: search as string } },
        ];
      }

      const skip = (parseInt(page as string) - 1) * parseInt(limit as string);
      const take = parseInt(limit as string);

      const [candidates, total] = await Promise.all([
        prisma.candidate.findMany({
          where,
          skip,
          take,
          orderBy: { updatedAt: 'desc' },
        }),
        prisma.candidate.count({ where }),
      ]);

      res.status(200).json({
        candidates,
        pagination: {
          total,
          page: parseInt(page as string),
          limit: parseInt(limit as string),
          totalPages: Math.ceil(total / parseInt(limit as string)),
        },
      });
    } catch (error) {
      logger.error('Get candidates error:', error);
      res.status(500).json({ error: 'Failed to fetch candidates' });
    }
  }

  static async getCandidateById(req: Request, res: Response) {
    try {
      const { organisationId } = req as any;
      const { candidateId } = req.params;

      const candidate = await prisma.candidate.findFirst({
        where: {
          id: candidateId,
          organisationId,
        },
        include: {
          applications: {
            include: {
              job: true,
              ownerRecruiter: {
                select: { id: true, fullName: true },
              },
            },
          },
        },
      });

      if (!candidate) {
        return res.status(404).json({ error: 'Candidate not found' });
      }

      res.status(200).json(candidate);
    } catch (error) {
      logger.error('Get candidate by ID error:', error);
      res.status(500).json({ error: 'Failed to fetch candidate' });
    }
  }

  static async updateCandidate(req: Request, res: Response) {
    try {
      const { organisationId } = req as any;
      const { candidateId } = req.params;
      const { fullName, email, phone, skills, jobFamily } = req.body;

      const candidate = await prisma.candidate.findFirst({
        where: {
          id: candidateId,
          organisationId,
        },
      });

      if (!candidate) {
        return res.status(404).json({ error: 'Candidate not found' });
      }

      const updated = await prisma.candidate.update({
        where: { id: candidateId },
        data: {
          fullName,
          email,
          phone,
          skills: skills || candidate.skills,
          jobFamily,
        },
      });

      logger.info(`Candidate updated: ${candidateId}`);
      res.status(200).json(updated);
    } catch (error) {
      logger.error('Update candidate error:', error);
      res.status(500).json({ error: 'Failed to update candidate' });
    }
  }

  static async correctExtractionValues(req: Request, res: Response) {
    try {
      const { organisationId } = req as any;
      const { candidateId } = req.params;
      const { fullName, email, phone, skills, jobFamily, extractionConfidence } = req.body;

      const candidate = await prisma.candidate.findFirst({
        where: {
          id: candidateId,
          organisationId,
        },
      });

      if (!candidate) {
        return res.status(404).json({ error: 'Candidate not found' });
      }

      // Preserve manual corrections - don't overwrite if already manually set
      const updated = await prisma.candidate.update({
        where: { id: candidateId },
        data: {
          fullName: fullName ?? candidate.fullName,
          email: email ?? candidate.email,
          phone: phone ?? candidate.phone,
          skills: skills ?? candidate.skills,
          jobFamily: jobFamily ?? candidate.jobFamily,
          extractionConfidence: extractionConfidence ?? candidate.extractionConfidence,
        },
      });

      logger.info(`Candidate extraction values corrected: ${candidateId}`);
      res.status(200).json(updated);
    } catch (error) {
      logger.error('Correct extraction values error:', error);
      res.status(500).json({ error: 'Failed to correct extraction values' });
    }
  }
}

export default CandidatesController;
