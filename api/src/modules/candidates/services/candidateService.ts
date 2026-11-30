import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

export class CandidateService {
  static async getUniqueCandidate(organisationId: string, email: string) {
    const candidate = await prisma.candidate.findFirst({
      where: {
        organisationId,
        email
      }
    });

    return candidate;
  }

  static async searchCandidates(organisationId: string, query: string) {
    const candidates = await prisma.candidate.findMany({
      where: {
        organisationId,
        OR: [
          { fullName: { contains: query } },
          { email: { contains: query } },
          { phone: { contains: query } }
        ]
      }
    });

    return candidates;
  }

  static async updateCandidate(
    candidateId: string,
    userId: string,
    updates: Partial<{
      fullName: string;
      email: string;
      phone: string;
      skills: any[];
      jobFamily: string;
    }>
  ) {
    const candidate = await prisma.candidate.update({
      where: { id: candidateId },
      updates
    });

    return candidate;
  }

  static async getWithApplications(candidateId: string) {
    const candidate = await prisma.candidate.findUnique({
      where: { id: candidateId },
      include: {
        applications: {
          include: {
            job: true,
            feedbacks: {
              orderBy: { submittedAt: 'desc' }
            }
          }
        }
      }
    });

    return candidate;
  }
}

export default CandidateService;
