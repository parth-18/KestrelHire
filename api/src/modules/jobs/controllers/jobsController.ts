import { Request, Response } from 'express';
import { PrismaClient, JobStatus } from '@prisma/client';
import logger from '../../../utils/logger';

const prisma = new PrismaClient();

export class JobsController {
  static async getJobs(req: Request, res: Response) {
    try {
      const { organisationId } = req as any;

      const jobs = await prisma.job.findMany({
        where: {
          organisationId,
        },
        orderBy: { title: 'asc' },
      });

      res.status(200).json(jobs);
    } catch (error) {
      logger.error('Get jobs error:', error);
      res.status(500).json({ error: 'Failed to fetch jobs' });
    }
  }

  static async getJobById(req: Request, res: Response) {
    try {
      const { organisationId } = req as any;
      const { jobId } = req.params;

      const job = await prisma.job.findFirst({
        where: {
          id: jobId,
          organisationId,
        },
      });

      if (!job) {
        return res.status(404).json({ error: 'Job not found' });
      }

      res.status(200).json(job);
    } catch (error) {
      logger.error('Get job by ID error:', error);
      res.status(500).json({ error: 'Failed to fetch job' });
    }
  }

  static async createJob(req: Request, res: Response) {
    try {
      const { organisationId } = req as any;
      const { title, department, jobFamily, description, status } = req.body;

      if (!title) {
        return res.status(400).json({ error: 'Job title is required' });
      }

      const job = await prisma.job.create({
        data: {
          organisationId,
          title,
          department,
          jobFamily,
          description,
          status: status || JobStatus.open,
        },
      });

      logger.info(`Job created: ${job.title} (${job.id})`);
      res.status(201).json(job);
    } catch (error) {
      logger.error('Create job error:', error);
      res.status(500).json({ error: 'Failed to create job' });
    }
  }

  static async updateJob(req: Request, res: Response) {
    try {
      const { organisationId } = req as any;
      const { jobId } = req.params;
      const { title, department, jobFamily, description, status } = req.body;

      const job = await prisma.job.update({
        where: {
          id: jobId,
          organisationId,
        },
        data: {
          title,
          department,
          jobFamily,
          description,
          status,
        },
      });

      logger.info(`Job updated: ${job.title} (${job.id})`);
      res.status(200).json(job);
    } catch (error) {
      logger.error('Update job error:', error);
      res.status(500).json({ error: 'Failed to update job' });
    }
  }

  static async deleteJob(req: Request, res: Response) {
    try {
      const { organisationId } = req as any;
      const { jobId } = req.params;

      await prisma.job.delete({
        where: {
          id: jobId,
          organisationId,
        },
      });

      res.status(200).json({ message: 'Job deleted successfully' });
    } catch (error) {
      logger.error('Delete job error:', error);
      res.status(500).json({ error: 'Failed to delete job' });
    }
  }
}

export default JobsController;
