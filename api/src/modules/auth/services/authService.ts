import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import logger from '../../../utils/logger';

const prisma = new PrismaClient();

export interface UserSession {
  userId: string;
  email: string;
  role: string;
  organisationId: string;
  name: string;
  sessionId: string;
  ipAddress?: string;
  userAgent?: string;
  created: Date;
  expires: Date;
}

export class AuthService {
  static async validateCredentials(email: string, password: string) {
    // Email is unique per organisation, not globally unique in the schema.
    const user = await prisma.user.findFirst({
      where: { email },
      include: { organisation: true }
    });

    if (!user || !user.isActive) {
      return null;
    }

    const isPasswordValid = await bcrypt.compare(password, user.passwordHash);
    if (!isPasswordValid) {
      return null;
    }

    return user;
  }

  static async generateToken(user: {
    id: string;
    email: string;
    role: string;
    organisationId: string;
    fullName: string;
  }) {
    return jwt.sign(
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
  }

  static async createSession(userId: string, ipAddress?: string, userAgent?: string) {
    const sessionId = `sess_${Date.now()}_${Math.random().toString(36).substring(2, 15)}`;

    await prisma.$transaction([
      prisma.$queryRaw`
        DELETE FROM sessions WHERE user_id = ${userId} AND expires_at < NOW()
      `,
      prisma.$queryRaw`
        INSERT INTO sessions (user_id, session_id, ip_address, user_agent, expires_at)
        VALUES (${userId}, ${sessionId}, ${ipAddress || NULL}, ${userAgent || NULL}, NOW() + INTERVAL 7 DAY)
      `
    ]);

    return { sessionId, expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000) };
  }

  static async invalidateSession(sessionId: string) {
    await prisma.$queryRaw`DELETE FROM sessions WHERE session_id = ${sessionId}`;
  }

  static async verifySession(sessionId: string, userId: string) {
    try {
      await prisma.$queryRaw`
        SELECT * FROM sessions WHERE session_id = ${sessionId} AND user_id = ${userId} AND expires_at > NOW()
      `;
      return true;
    } catch (error) {
      return false;
    }
  }

  static async getActiveSessions(userId: string) {
    const sessions = await prisma.$queryRaw`
      SELECT session_id FROM sessions WHERE user_id = ${userId} AND expires_at > NOW()
    `;
    return sessions as any[];
  }
}

export default AuthService;
