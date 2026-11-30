import { Request, Response, NextFunction } from 'express';
import { PrismaClient } from '@prisma/client';
import logger from '../../../utils/logger';

const prisma = new PrismaClient();

export interface TenantRequest extends Request {
  user?: {
    id: string;
    email: string;
    role: string;
    organisationId: string;
    name: string;
  };
}

export const tenantScope = (req: TenantRequest, res: Response, next: NextFunction) => {
  if (!req.user) {
    return res.status(401).json({ error: 'Authentication required' });
  }

  // Inject organisation ID into request for downstream use
  (req as any).organisationId = req.user.organisationId;
  (req as any).userRole = req.user.role;

  next();
};

export default tenantScope;
