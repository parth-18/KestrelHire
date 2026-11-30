import { PrismaClient, Role } from '@prisma/client';
import * as fs from 'fs';
import * as path from 'path';
import logger from '../../../utils/logger';

const prisma = new PrismaClient();

export interface CsvImportRow {
  email: string;
  full_name: string;
  role: string;
  timezone: string;
}

export interface CsvImportResult {
  totalRows: number;
  successfulRows: number;
  failedRows: number;
  errors: Array<{
    row: number;
    email?: string;
    reason: string;
  }>;
  importedUsers: Array<{
    id: string;
    email: string;
    fullName: string;
    role: string;
  }>;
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

/**
 * Validate email format
 */
function isValidEmail(email: string): boolean {
  const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
  return emailRegex.test(email.trim());
}

export class CsvImportService {
  /**
   * Parse and import users from CSV file
   * Exact columns required: email,full_name,role,timezone
   */
  static async importUsersFromCSV(
    filePath: string,
    organisationId: string,
    userId: string
  ): Promise<CsvImportResult> {
    try {
      const result: CsvImportResult = {
        totalRows: 0,
        successfulRows: 0,
        failedRows: 0,
        errors: [],
        importedUsers: [],
      };

      // Read CSV file
      const csvContent = fs.readFileSync(filePath, 'utf-8');
      const lines = csvContent.trim().split('\n');

      if (lines.length === 0) {
        return result;
      }

      // Parse header
      const headers = lines[0].split(',').map((h) => h.trim());
      const expectedHeaders = ['email', 'full_name', 'role', 'timezone'];

      // Validate headers
      const missingHeaders = expectedHeaders.filter((h) => !headers.includes(h));
      if (missingHeaders.length > 0) {
        throw new Error(`Missing required headers: ${missingHeaders.join(', ')}`);
      }

      // Get column indices
      const colIndices: Record<string, number> = {};
      headers.forEach((h, i) => {
        colIndices[h.trim()] = i;
      });

      // Process each data row
      for (let i = 1; i < lines.length; i++) {
        const line = lines[i].trim();
        if (!line) continue;

        const values = line.split(',').map((v) => v.trim());
        const rowNumber = i + 1; // 1-indexed for user display
        result.totalRows += 1;

        const email = values[colIndices['email']] || '';
        const fullName = values[colIndices['full_name']] || '';
        const role = values[colIndices['role']] || '';
        const timezone = values[colIndices['timezone']] || '';

        // Validate each field
        const errors: string[] = [];

        if (!email) {
          errors.push('Email is required');
        } else if (!isValidEmail(email)) {
          errors.push('Invalid email format');
        }

        if (!fullName) {
          errors.push('Full name is required');
        }

        const validRoles = ['admin', 'recruiter', 'interviewer'];
        if (!validRoles.includes(role)) {
          errors.push(`Role must be one of: ${validRoles.join(', ')}`);
        }

        if (!timezone) {
          errors.push('Timezone is required');
        } else if (!isValidIANATimezone(timezone)) {
          errors.push('Invalid timezone. Must be a valid IANA timezone');
        }

        // Check if email already exists in organisation
        if (email && isValidEmail(email)) {
          const existingUser = await prisma.user.findFirst({
            where: {
              email,
              organisationId,
            },
          });
          if (existingUser) {
            errors.push('Email is already registered in this organisation');
          }
        }

        if (errors.length > 0) {
          result.failedRows += 1;
          result.errors.push({
            row: rowNumber,
            email: email || undefined,
            reason: errors.join('; '),
          });
          continue;
        }

        // Import valid row
        try {
          const hashedPassword = await this.generateDefaultPassword();

          const user = await prisma.user.create({
            data: {
              organisationId,
              fullName,
              email,
              passwordHash: hashedPassword,
              role: role as Role,
              timezone,
              isActive: true,
            },
          });

          result.successfulRows += 1;
          result.importedUsers.push({
            id: user.id,
            email: user.email,
            fullName: user.fullName,
            role: user.role,
          });

          logger.info(`User imported: ${email} (${role}) in organisation ${organisationId}`);
        } catch (createError) {
          result.failedRows += 1;
          result.errors.push({
            row: rowNumber,
            email,
            reason: createError instanceof Error ? createError.message : 'Failed to create user',
          });
        }
      }

      // Create audit log for import
      await prisma.auditLog.create({
        data: {
          organisationId,
          applicationId: undefined,
          actorUserId: userId,
          action: 'application_created', // Reusing closest action - in production add user_imported
          newValue: {
            action: 'csv_user_import',
            totalRows: result.totalRows,
            successfulRows: result.successfulRows,
            failedRows: result.failedRows,
            importedBy: userId,
            importedAt: new Date().toISOString(),
          },
        },
      });

      logger.info(`CSV import completed: ${result.successfulRows}/${result.totalRows} users imported`);

      return result;
    } catch (error) {
      logger.error('CSV import error:', error);
      throw error;
    }
  }

  /**
   * Generate a default password for new users
   * In production, this would send an invite email instead
   */
  private static async generateDefaultPassword(): Promise<string> {
    const bcrypt = require('bcryptjs');
    const defaultPassword = 'Kestrel2024!';
    return bcrypt.hash(defaultPassword, 10);
  }

  /**
   * Validate CSV file before processing
   * Returns parseable rows without importing
   */
  static async validateCSV(filePath: string): Promise<{
    valid: boolean;
    headers: string[];
    rowCount: number;
    errors: string[];
  }> {
    try {
      const csvContent = fs.readFileSync(filePath, 'utf-8');
      const lines = csvContent.trim().split('\n');

      if (lines.length === 0) {
        return {
          valid: false,
          headers: [],
          rowCount: 0,
          errors: ['CSV file is empty'],
        };
      }

      const headers = lines[0].split(',').map((h) => h.trim());
      const expectedHeaders = ['email', 'full_name', 'role', 'timezone'];
      const missingHeaders = expectedHeaders.filter((h) => !headers.includes(h));

      const errors: string[] = [];

      if (missingHeaders.length > 0) {
        errors.push(`Missing required headers: ${missingHeaders.join(', ')}`);
      }

      // Validate each row
      for (let i = 1; i < lines.length; i++) {
        const line = lines[i].trim();
        if (!line) continue;

        const values = line.split(',').map((v) => v.trim());
        const rowNumber = i + 1;

        const email = values[0] || '';
        const fullName = values[1] || '';
        const role = values[2] || '';
        const timezone = values[3] || '';

        if (!email || !isValidEmail(email)) {
          errors.push(`Row ${rowNumber}: Invalid email`);
        }
        if (!fullName) {
          errors.push(`Row ${rowNumber}: Full name is required`);
        }
        if (!['admin', 'recruiter', 'interviewer'].includes(role)) {
          errors.push(`Row ${rowNumber}: Invalid role`);
        }
        if (!timezone || !isValidIANATimezone(timezone)) {
          errors.push(`Row ${rowNumber}: Invalid timezone`);
        }
      }

      return {
        valid: errors.length === 0,
        headers,
        rowCount: lines.length - 1,
        errors,
      };
    } catch (error) {
      return {
        valid: false,
        headers: [],
        rowCount: 0,
        errors: [error instanceof Error ? error.message : 'Failed to validate CSV'],
      };
    }
  }
}

export default CsvImportService;
