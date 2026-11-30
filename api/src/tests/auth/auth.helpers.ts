import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { Request, Response } from 'express';

// Test utilities for authentication
const prisma = new PrismaClient();

export const createTestUser = async (overrides: any = {}) => {
  const passwordHash = await bcrypt.hash('testpassword123', 10);
  return await prisma.user.create({
    data: {
      fullName: 'Test User',
      email: 'test@example.com',
      passwordHash,
      role: 'recruiter',
      timezone: 'UTC',
      isActive: true,
      organisationId: overrides.organisationId || 'test-org-id'
    }
  });
};

export const generateTestToken = (user: any) => {
  return jwt.sign(
    {
      userId: user.id,
      email: user.email,
      role: user.role,
      organisationId: user.organisationId,
      name: user.fullName
    },
    process.env.JWT_SECRET || 'test-secret-key',
    { expiresIn: '1h' }
  );
};

export const createAuthHeader = (token: string) => {
  return `Bearer ${token}`;
};

// Test validation helpers
export const validateLoginResponse = (response: any) => {
  expect(response.status).toBe(200);
  expect(response.body.token).toBeDefined();
  expect(response.body.user).toBeDefined();
  expect(response.body.user.email).toBeDefined();
  expect(response.body.user.role).toBeDefined();
  expect(response.body.user.organisationId).toBeDefined();
};

export const validateAuthError = (response: any, statusCode: number) => {
  expect(response.status).toBe(statusCode);
  expect(response.body.error).toBeDefined();
};
