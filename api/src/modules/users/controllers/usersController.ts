import { Request, Response } from 'express';
import { CsvImportService } from '../services/csvImportService';
import logger from '../../../utils/logger';
import multer from 'multer';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

// Multer for CSV file upload (memory storage)
const csvUpload = multer({
  storage: multer.memoryStorage(),
  fileFilter: (req, file, cb) => {
    if (file.mimetype === 'text/csv' || file.originalname.endsWith('.csv')) {
      cb(null, true);
    } else {
      cb(new Error('Only CSV files are allowed'));
    }
  },
  limits: {
    fileSize: 5 * 1024 * 1024, // 5 MB
  },
});

export class UsersController {
  static async getUsers(req: Request, res: Response) {
    try {
      const { organisationId, userRole } = req as any;
      const userId = req.user?.id;
      const { role, status, page = 1, limit = 20 } = req.query;

      const where: any = { organisationId };

      if (role) {
        where.role = role;
      }

      if (status === 'active') {
        where.isActive = true;
      } else if (status === 'inactive') {
        where.isActive = false;
      }

      // Interviewers can only see themselves
      if (userRole === 'interviewer') {
        where.id = userId;
      }

      const skip = (parseInt(page as string) - 1) * parseInt(limit as string);
      const take = parseInt(limit as string);

      const [users, total] = await Promise.all([
        prisma.user.findMany({
          where,
          select: {
            id: true,
            fullName: true,
            email: true,
            role: true,
            timezone: true,
            isActive: true,
            createdAt: true,
          },
          skip,
          take,
          orderBy: { createdAt: 'desc' },
        }),
        prisma.user.count({ where }),
      ]);

      res.status(200).json({
        users,
        pagination: {
          total,
          page: parseInt(page as string),
          limit: parseInt(limit as string),
          totalPages: Math.ceil(total / parseInt(limit as string)),
        },
      });
    } catch (error) {
      logger.error('Get users error:', error);
      res.status(500).json({ error: 'Failed to fetch users' });
    }
  }

  static async createUser(req: Request, res: Response) {
    try {
      const { organisationId } = req as any;
      const { fullName, email, role, timezone, password } = req.body;
      const userId = req.user?.id;

      if (!userId) {
        return res.status(401).json({ error: 'Authentication required' });
      }

      // Validate required fields
      if (!fullName || !email || !role || !timezone) {
        return res.status(400).json({ error: 'All fields are required' });
      }

      // Validate role
      const validRoles = ['admin', 'recruiter', 'interviewer'];
      if (!validRoles.includes(role)) {
        return res.status(400).json({ error: 'Invalid role' });
      }

      // Check if email already exists
      const existing = await prisma.user.findFirst({
        where: { email, organisationId },
      });
      if (existing) {
        return res.status(409).json({ error: 'Email already registered in this organisation' });
      }

      const bcrypt = require('bcryptjs');
      const passwordHash = await bcrypt.hash(password || 'Kestrel2024!', 10);

      const user = await prisma.user.create({
        data: {
          organisationId,
          fullName,
          email,
          passwordHash,
          role: role as any,
          timezone,
          isActive: true,
        },
        select: {
          id: true,
          fullName: true,
          email: true,
          role: true,
          timezone: true,
          isActive: true,
        },
      });

      // Audit log
      await prisma.auditLog.create({
        data: {
          organisationId,
          actorUserId: userId,
          action: 'application_created', // Reusing closest action
          newValue: {
            action: 'user_created',
            userId: user.id,
            email: user.email,
            role: user.role,
            createdBy: userId,
          },
        },
      });

      logger.info(`User created: ${email} (${role}) by ${userId}`);

      res.status(201).json(user);
    } catch (error) {
      logger.error('Create user error:', error);
      res.status(500).json({ error: 'Failed to create user' });
    }
  }

  static async updateUserStatus(req: Request, res: Response) {
    try {
      const { userId } = req.params;
      const { isActive } = req.body;
      const { organisationId } = req as any;
      const actorId = req.user?.id;

      if (!actorId) {
        return res.status(401).json({ error: 'Authentication required' });
      }

      const user = await prisma.user.findFirst({
        where: { id: userId, organisationId },
      });

      if (!user) {
        return res.status(404).json({ error: 'User not found' });
      }

      const updated = await prisma.user.update({
        where: { id: userId },
        data: { isActive: isActive === true },
        select: {
          id: true,
          fullName: true,
          email: true,
          role: true,
          isActive: true,
        },
      });

      // Audit log
      await prisma.auditLog.create({
        data: {
          organisationId,
          actorUserId: actorId,
          action: 'application_created',
          newValue: {
            action: 'user_status_updated',
            targetUserId: userId,
            isActive: updated.isActive,
            updatedBy: actorId,
          },
        },
      });

      res.status(200).json(updated);
    } catch (error) {
      logger.error('Update user status error:', error);
      res.status(500).json({ error: 'Failed to update user status' });
    }
  }

  static async importUsers(req: Request, res: Response) {
    try {
      const { organisationId } = req as any;
      const userId = req.user?.id;

      if (!userId) {
        return res.status(401).json({ error: 'Authentication required' });
      }

      if (!req.file) {
        return res.status(400).json({ error: 'CSV file is required' });
      }

      // Save uploaded file to temp location
      const tempPath = `/tmp/csv-import-${Date.now()}.csv`;
      require('fs').writeFileSync(tempPath, req.file.buffer);

      const result = await CsvImportService.importUsersFromCSV(
        tempPath,
        organisationId,
        userId
      );

      // Clean up temp file
      try {
        require('fs').unlinkSync(tempPath);
      } catch {}

      res.status(200).json({
        message: `Import completed: ${result.successfulRows}/${result.totalRows} users imported`,
        ...result,
      });
    } catch (error) {
      logger.error('CSV import error:', error);
      res.status(400).json({ error: error instanceof Error ? error.message : 'Failed to import users' });
    }
  }

  static async validateCsvFile(req: Request, res: Response) {
    try {
      if (!req.file) {
        return res.status(400).json({ error: 'CSV file is required' });
      }

      const tempPath = `/tmp/csv-validate-${Date.now()}.csv`;
      require('fs').writeFileSync(tempPath, req.file.buffer);

      const validation = await CsvImportService.validateCSV(tempPath);

      // Clean up
      try {
        require('fs').unlinkSync(tempPath);
      } catch {}

      res.status(200).json(validation);
    } catch (error) {
      res.status(500).json({ error: 'Failed to validate CSV' });
    }
  }
}

export default UsersController;
