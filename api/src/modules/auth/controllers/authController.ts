import { Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { PrismaClient } from '@prisma/client';
import logger from '../../../utils/logger';

const prisma = new PrismaClient();

export class AuthController {
  static async login(req: Request, res: Response) {
    try {
      const { email, password } = req.body;

      if (!email || !password) {
        return res.status(400).json({ error: 'Email and password are required' });
      }

      // Find user by email
      // Email is unique per organisation, not globally unique in the schema.
      const user = await prisma.user.findFirst({
        where: { email },
        include: { organisation: true }
      });

      if (!user) {
        return res.status(401).json({ error: 'Invalid credentials' });
      }

      // Check if user is active
      if (!user.isActive) {
        return res.status(403).json({ error: 'User account is disabled' });
      }

      // Verify password
      const isValidPassword = await bcrypt.compare(password, user.passwordHash);
      if (!isValidPassword) {
        return res.status(401).json({ error: 'Invalid credentials' });
      }

      // Create JWT token
      const token = jwt.sign(
        {
          userId: user.id,
          email: user.email,
          role: user.role,
          organisationId: user.organisationId,
          name: user.fullName
        },
        process.env.JWT_SECRET || 'development-secret-key',
        { expiresIn: '7d' }
      );

      logger.info(`User logged in: ${user.email} (${user.role})`);

      res.status(200).json({
        token,
        user: {
          id: user.id,
          email: user.email,
          fullName: user.fullName,
          role: user.role,
          organisationId: user.organisationId,
          timezone: user.timezone
        }
      });
    } catch (error) {
      logger.error('Login error:', error);
      res.status(500).json({ error: 'Login failed' });
    }
  }

  static async logout(req: Request, res: Response) {
    try {
      // In a real deployment, you would invalidate the token on a blacklist or using Redis
      // For now, we'll just acknowledge the logout
      logger.info(`User logged out: ${req.user?.email}`);
      res.status(200).json({ message: 'Logged out successfully' });
    } catch (error) {
      logger.error('Logout error:', error);
      res.status(500).json({ error: 'Logout failed' });
    }
  }

  static async getCurrentUser(req: Request, res: Response) {
    try {
      res.status(200).json(req.user);
    } catch (error) {
      logger.error('Get current user error:', error);
      res.status(500).json({ error: 'Failed to fetch user data' });
    }
  }
}

export default AuthController;
