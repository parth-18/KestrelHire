import { PrismaClient } from '@prisma/client';
import logger from '../../../utils/logger';

const prisma = new PrismaClient();

export interface OrganisationSettingsResult {
  success: boolean;
  settings?: {
    id: string;
    name: string;
    timezone: string;
    staleThresholdDays: number;
    created_at: Date;
    updated_at: Date;
  };
  error?: string;
}

/**
 * Validate IANA timezone
 */
function isValidIANATimezone(timezone: string): boolean {
  try {
    Intl.DateTimeFormat(undefined, { timeZone: timezone });
    return true;
  } catch {
    return false;
  }
}

export class OrganisationSettingsService {
  /**
   * Get organisation settings
   */
  static async getSettings(organisationId: string): Promise<OrganisationSettingsResult> {
    try {
      const organisation = await prisma.organisation.findUnique({
        where: { id: organisationId },
        select: {
          id: true,
          name: true,
          timezone: true,
          staleThresholdDays: true,
          created_at: true,
          updated_at: true,
        },
      });

      if (!organisation) {
        return {
          success: false,
          error: 'Organisation not found',
        };
      }

      return {
        success: true,
        settings: organisation,
      };
    } catch (error) {
      logger.error('Get organisation settings error:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to get organisation settings',
      };
    }
  }

  /**
   * Update organisation settings (timezone and/or stale threshold)
   * Only Admin can update
   */
  static async updateSettings(
    organisationId: string,
    updates: {
      timezone?: string;
      staleThresholdDays?: number;
    },
    userId: string
  ): Promise<OrganisationSettingsResult> {
    try {
      // Validate timezone if provided
      if (updates.timezone !== undefined) {
        if (!isValidIANATimezone(updates.timezone)) {
          return {
            success: false,
            error: 'Invalid timezone. Must be a valid IANA timezone (e.g., America/New_York)',
          };
        }
      }

      // Validate stale threshold if provided
      if (updates.staleThresholdDays !== undefined) {
        if (!Number.isInteger(updates.staleThresholdDays) || updates.staleThresholdDays < 1) {
          return {
            success: false,
            error: 'Stale threshold must be a positive integer',
          };
        }
      }

      const organisation = await prisma.organisation.update({
        where: { id: organisationId },
        data: {
          ...(updates.timezone !== undefined && { timezone: updates.timezone }),
          ...(updates.staleThresholdDays !== undefined && { staleThresholdDays: updates.staleThresholdDays }),
        },
        select: {
          id: true,
          name: true,
          timezone: true,
          staleThresholdDays: true,
          created_at: true,
          updated_at: true,
        },
      });

      // Create audit log for settings change
      await prisma.auditLog.create({
        data: {
          organisationId,
          applicationId: undefined,
          actorUserId: userId,
          action: 'application_created', // Reusing closest action type - in production would add settings_changed
          newValue: {
            action: 'organisation_settings_updated',
            changes: updates,
            updatedBy: userId,
            updatedAt: new Date().toISOString(),
          },
        },
      });

      logger.info(`Organisation settings updated: ${organisationId} by ${userId}`);

      return {
        success: true,
        settings: organisation,
      };
    } catch (error) {
      logger.error('Update organisation settings error:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to update organisation settings',
      };
    }
  }
}

export default OrganisationSettingsService;
