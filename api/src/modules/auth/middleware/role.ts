import { Request, Response, NextFunction } from 'express';
import { Role } from '@prisma/client';

export interface AuthorizedRequest extends Request {
  user?: {
    id: string;
    email: string;
    role: Role;
    organisationId: string;
    name: string;
  };
}

export const requireRole = (...allowedRoles: Role[]) => {
  return (req: AuthorizedRequest, res: Response, next: NextFunction) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required' });
    }

    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({ error: 'Insufficient permissions' });
    }

    next();
  };
};

export const requireAdmin = requireRole(Role.admin);
export const requireRecruiter = requireRole(Role.admin, Role.recruiter);
export const requireInterviewer = requireRole(Role.admin, Role.recruiter, Role.interviewer);

export default requireRole;
