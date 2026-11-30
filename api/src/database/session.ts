import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

export type Session = {
  userId: string;
  email: string;
  role: string;
  organisationId: string;
  name: string;
  createdAt: Date;
  updatedAt: Date;
};

export type AuthenticatedUser = {
  id: string;
  email: string;
  fullName: string;
  role: string;
  organisationId: string;
  organisationName: string;
  timezone: string;
};

export const getAuthenticatedUser = async (userId: string, token: string) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      include: { organisation: true }
    });

    if (!user || !user.isActive) {
      throw new Error('User not found or inactive');
    }

    const session = await prisma.$queryRaw`
      SELECT * FROM sessions 
      WHERE user_id = ${userId} 
      AND session_id = ${token.replace(/^sess_/g, '')}
      AND expires_at > NOW()
    `;

    if (!session || !(session as any[])[0]) {
      throw new Error('Invalid or expired session');
    }

    return {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      role: user.role,
      organisationId: user.organisationId,
      organisationName: user.organisation.name,
      timezone: user.timezone
    };
  } catch (error) {
    logger.error('User authentication error:', error);
    throw error;
  }
};

export default prisma;
