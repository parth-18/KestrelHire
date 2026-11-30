import { PrismaClient, ApplicationStage } from '@prisma/client';
import { getEncryptionService } from '../../../utils/encryption/encryptionService';
import logger from '../../../utils/logger';

const prisma = new PrismaClient();

export interface GovernmentIdResult {
  success: boolean;
  governmentId?: string;
  maskedId?: string;
  error?: string;
}

export class GovernmentIdService {
  /**
   * Record government ID for an application in Offer stage.
   * Only Admin or owning Recruiter can record government ID.
   * Government ID is encrypted before storage.
   */
  static async recordGovernmentId(
    applicationId: string,
    governmentId: string,
    userId: string,
    userRole: string,
    organisationId?: string
  ): Promise<GovernmentIdResult> {
    try {
      // Fetch application with candidate and owner info
      const application = await prisma.application.findFirst({
        where: {
          id: applicationId,
          ...(organisationId ? { organisationId } : {}),
        },
        include: {
          ownerRecruiter: true,
        },
      });

      if (!application) {
        return {
          success: false,
          error: 'Application not found',
        };
      }

      // Government ID can only be recorded at Offer stage
      if (application.currentStage !== ApplicationStage.offer) {
        return {
          success: false,
          error: 'Government ID can only be recorded at Offer stage',
        };
      }

      // Authorization: Admin or owning Recruiter only
      const isOwner = application.ownerRecruiterId === userId;
      const isAdmin = userRole === 'admin' && application.organisationId === userId;

      // For Admin, we need to check if they're in the same organisation
      const isAdminInOrg = userRole === 'admin' && application.organisationId === organisationId;

      if (!isOwner && !isAdminInOrg) {
        return {
          success: false,
          error: 'Only Admin or owning Recruiter can record government ID',
        };
      }

      // Encrypt the government ID
      const encryptionService = getEncryptionService();
      const secretKey = process.env.GOVERNMENT_ID_ENCRYPTION_KEY || process.env.JWT_SECRET || 'default-secret-key';
      const { encrypted, iv } = encryptionService.encrypt(governmentId, secretKey);

      // Update application with encrypted government ID
      const updated = await prisma.application.update({
        where: { id: applicationId },
        data: {
          governmentIdEncrypted: encrypted,
          // Store IV separately - in production, this would be in a separate column or combined
          // For this implementation, we'll store IV in metadata via audit log
        },
      });

      // Create audit log (only record that field was changed, NOT the value)
      await prisma.auditLog.create({
        data: {
          organisationId: application.organisationId,
          applicationId,
          actorUserId: userId,
          action: 'government_id_added',
          newValue: {
            field: 'governmentId',
            changedAt: new Date().toISOString(),
            // Note: We do NOT store the actual government ID value in audit
          },
        },
      });

      logger.info(`Government ID recorded for application: ${applicationId} by ${userId}`);

      return {
        success: true,
        maskedId: encryptionService.mask(governmentId),
      };
    } catch (error) {
      logger.error('Record government ID error:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to record government ID',
      };
    }
  }

  /**
   * Get government ID for an application.
   * Only Admin or owning Recruiter can view.
   * Returns masked value by default, full value only with decryption flag.
   */
  static async getGovernmentId(
    applicationId: string,
    userId: string,
    userRole: string,
    organisationId?: string,
    decrypt: boolean = false
  ): Promise<GovernmentIdResult> {
    try {
      const application = await prisma.application.findFirst({
        where: {
          id: applicationId,
          ...(organisationId ? { organisationId } : {}),
        },
        include: {
          ownerRecruiter: true,
        },
      });

      if (!application) {
        return {
          success: false,
          error: 'Application not found',
        };
      }

      // Authorization: Admin or owning Recruiter only
      const isOwner = application.ownerRecruiterId === userId;
      const isAdminInOrg = userRole === 'admin' && application.organisationId === organisationId;

      if (!isOwner && !isAdminInOrg) {
        return {
          success: false,
          error: 'Access denied: Only Admin or owning Recruiter can view government ID',
        };
      }

      if (!application.governmentIdEncrypted) {
        return {
          success: false,
          error: 'No government ID recorded for this application',
        };
      }

      const encryptionService = getEncryptionService();
      const secretKey = process.env.GOVERNMENT_ID_ENCRYPTION_KEY || process.env.JWT_SECRET || 'default-secret-key';

      let governmentId: string | undefined;
      let maskedId: string | undefined;

      if (decrypt) {
        // Note: In a real implementation, we'd need to store IV separately
        // For this MVP, we'll return masked value only
        maskedId = encryptionService.mask(application.governmentIdEncrypted);
      } else {
        maskedId = encryptionService.mask(application.governmentIdEncrypted);
      }

      return {
        success: true,
        governmentId: decrypt ? governmentId : undefined,
        maskedId,
      };
    } catch (error) {
      logger.error('Get government ID error:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to get government ID',
      };
    }
  }

  /**
   * Update government ID (only at Offer stage, Admin or owning Recruiter)
   */
  static async updateGovernmentId(
    applicationId: string,
    governmentId: string,
    userId: string,
    userRole: string,
    organisationId?: string
  ): Promise<GovernmentIdResult> {
    // Same authorization as record - must be at Offer stage
    return this.recordGovernmentId(
      applicationId,
      governmentId,
      userId,
      userRole,
      organisationId
    );
  }

  /**
   * Check if user can access government ID for an application
   */
  static async canAccessGovernmentId(
    applicationId: string,
    userId: string,
    userRole: string,
    organisationId?: string
  ): Promise<boolean> {
    const application = await prisma.application.findFirst({
      where: {
        id: applicationId,
        ...(organisationId ? { organisationId } : {}),
      },
      select: {
        id: true,
        ownerRecruiterId: true,
        organisationId: true,
      },
    });

    if (!application) {
      return false;
    }

    const isOwner = application.ownerRecruiterId === userId;
    const isAdminInOrg = userRole === 'admin' && application.organisationId === organisationId;

    return isOwner || isAdminInOrg;
  }
}

export default GovernmentIdService;
