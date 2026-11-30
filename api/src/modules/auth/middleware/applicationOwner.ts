import { Request, Response, NextFunction } from 'express';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

export interface ApplicationOwnerRequest extends Request {
  user?: {
    id: string;
    email: string;
    role: string;
    organisationId: string;
    name: string;
  };
}

export const checkApplicationOwner = async (
  req: ApplicationOwnerRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required' });
    }

    const applicationId = req.params.applicationId || req.body.applicationId;

    if (!applicationId) {
      return res.status(400).json({ error: 'Application ID required' });
    }

    const application = await prisma.application.findUnique({
      where: { id: applicationId },
      select: { ownerRecruiterId: true, organisationId: true }
    });

    if (!application) {
      return res.status(404).json({ error: 'Application not found' });
    }

    // Admin can access all applications in their organisation
    if (req.user.role === 'admin' && application.organisationId === req.user.organisationId) {
      next();
      return;
    }

    // Recruiter can access only owned applications
    if (req.user.role === 'recruiter' && application.ownerRecruiterId === req.user.id) {
      next();
      return;
    }

    // Interviewer can access applications assigned to them
    if (req.user.role === 'interviewer') {
      const assignment = await prisma.interviewAssignment.findFirst({
        where: {
          applicationId,
          interviewerId: req.user.id,
          isActive: true
        }
      });

      if (assignment) {
        next();
        return;
      }
    }

    return res.status(403).json({ error: 'Access denied to this application' });
  } catch (error) {
    console.error('Application owner check error:', error);
    res.status(500).json({ error: 'Authorization check failed' });
  }
};

export default checkApplicationOwner;
