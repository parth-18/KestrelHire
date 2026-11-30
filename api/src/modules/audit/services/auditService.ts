import { PrismaClient } from '@prisma/client';
import logger from '../../../utils/logger';

const prisma = new PrismaClient();

export interface AuditLogEntry {
  id: string;
  applicationId?: string;
  actorUserId: string;
  actorName?: string;
  actorEmail?: string;
  action: string;
  oldValue?: any;
  newValue?: any;
  metadata?: any;
  createdAt: Date;
}

export class AuditService {
  /**
   * Get audit logs for an application
   */
  static async getApplicationAuditLogs(
    applicationId: string,
    organisationId: string
  ) {
    const logs = await prisma.auditLog.findMany({
      where: {
        applicationId,
        organisationId,
      },
      include: {
        actor: {
          select: {
            id: true,
            fullName: true,
            email: true,
            role: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return logs.map((log) => ({
      id: log.id,
      applicationId: log.applicationId,
      actorUserId: log.actorUserId,
      actorName: log.actor?.fullName,
      actorEmail: log.actor?.email,
      actorRole: log.actor?.role,
      action: log.action,
      oldValue: log.oldValue,
      newValue: log.newValue,
      metadata: log.metadata,
      createdAt: log.createdAt,
    }));
  }

  /**
   * Get audit logs for an organisation
   * Admin only - organisation-wide audit history
   */
  static async getOrganisationAuditLogs(
    organisationId: string,
    page = 1,
    limit = 50,
    filters?: {
      action?: string;
      actorUserId?: string;
      dateFrom?: Date;
      dateTo?: Date;
    }
  ) {
    const where: any = {
      organisationId,
    };

    if (filters?.action) {
      where.action = filters.action;
    }

    if (filters?.actorUserId) {
      where.actorUserId = filters.actorUserId;
    }

    if (filters?.dateFrom || filters?.dateTo) {
      where.createdAt = {};
      if (filters.dateFrom) where.createdAt.gte = filters.dateFrom;
      if (filters.dateTo) where.createdAt.lte = filters.dateTo;
    }

    const skip = (page - 1) * limit;

    const [logs, total] = await Promise.all([
      prisma.auditLog.findMany({
        where,
        include: {
          actor: {
            select: {
              id: true,
              fullName: true,
              email: true,
              role: true,
            },
          },
          application: {
            select: {
              id: true,
              candidate: {
                select: {
                  fullName: true,
                },
              },
            },
          },
        },
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
      }),
      prisma.auditLog.count({ where }),
    ]);

    return {
      logs: logs.map((log) => ({
        id: log.id,
        applicationId: log.applicationId,
        candidateName: log.application?.candidate?.fullName,
        actorUserId: log.actorUserId,
        actorName: log.actor?.fullName,
        actorEmail: log.actor?.email,
        actorRole: log.actor?.role,
        action: log.action,
        oldValue: log.oldValue,
        newValue: log.newValue,
        metadata: log.metadata,
        createdAt: log.createdAt,
      })),
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * Get available audit actions for filter dropdown
   */
  static async getAuditActions() {
    const actions = await prisma.auditLog.findMany({
      where: {},
      select: {
        action: true,
      },
      distinct: ['action'],
    });

    return actions.map((a) => a.action);
  }
}

export default AuditService;
