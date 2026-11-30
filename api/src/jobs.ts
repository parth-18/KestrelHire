import { Role } from '@prisma/client';
import prisma from './database/prismaClient';

// Example of connecting to database and performing operations
export async function getJobs(organisationId: string) {
  return await prisma.job.findMany({
    where: { organisationId },
    orderBy: { title: 'asc' }
  });
}

export async function getJob(organisationId: string, jobId: string) {
  return await prisma.job.findFirst({
    where: {
      id: jobId,
      organisationId
    }
  });
}

export default prisma;
