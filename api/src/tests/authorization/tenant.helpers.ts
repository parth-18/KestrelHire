import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

export const testTenantIsolation = async (
  userOrgId: string,
  targetOrgId: string
) => {
  // Should not be able to access data from another organisation
  const applications = await prisma.application.findMany({
    where: { organisationId: targetOrgId }
  });
  
  if (userOrgId !== targetOrgId && applications.length > 0) {
    throw new Error('Tenant isolation breach: user can see applications from another organisation');
  }
  
  return true;
};

export const testRoleAccess = (
  userRole: string,
  allowedRoles: string[]
) => {
  if (!allowedRoles.includes(userRole)) {
    throw new Error(`Role ${userRole} not authorized for this action`);
  }
  
  return true;
};
