import { PrismaClient, ResumeProcessingStatus } from '@prisma/client';
import { getS3Service } from '../../../utils/s3/s3Service';
import { ResumeExtractionService, ExtractedFields } from '../../../utils/pdf/extractionService';
import logger from '../../../utils/logger';

const prisma = new PrismaClient();

export interface UploadResult {
  candidateId: string;
  storageKey: string;
  processingStatus: ResumeProcessingStatus;
}

export class ResumeService {
  static async uploadResume(
    applicationId: string,
    buffer: Buffer,
    originalFilename: string,
    mimeType: string
  ): Promise<UploadResult> {
    // Validate file type (MIME and signature)
    if (mimeType !== 'application/pdf' && mimeType !== 'application/x-pdf') {
      throw new Error('Only PDF files are allowed');
    }

    if (!ResumeExtractionService.isValidPDF(buffer)) {
      throw new Error('Invalid PDF file signature');
    }

    if (buffer.length === 0) {
      throw new Error('Empty file');
    }

    if (buffer.length > 10 * 1024 * 1024) {
      throw new Error('File size exceeds 10 MB limit');
    }

    // Get application to verify it exists and get organisation/candidate info
    const application = await prisma.application.findUnique({
      where: { id: applicationId },
      include: { candidate: true },
    });

    if (!application) {
      throw new Error('Application not found');
    }

    // Generate storage key
    const storageKey = `resumes/${application.organisationId}/${applicationId}/${Date.now()}_${originalFilename}`;

    // Upload to S3/MinIO
    const s3Service = getS3Service();
    await s3Service.uploadFile(storageKey, buffer, mimeType);

    // Create/update candidate with storage info
    const candidate = await prisma.candidate.update({
      where: { id: application.candidateId },
      data: {
        resumeStorageKey: storageKey,
        resumeFilename: originalFilename,
        resumeProcessingStatus: ResumeProcessingStatus.pending,
        resumeProcessingError: null,
      },
    });

    // Start processing (async - in production this would be a worker job)
    try {
      await this.processResume(candidate.id, buffer);
    } catch (error) {
      logger.error('Resume processing failed:', error);
      await prisma.candidate.update({
        where: { id: candidate.id },
        data: {
          resumeProcessingStatus: ResumeProcessingStatus.failed,
          resumeProcessingError: error instanceof Error ? error.message : 'Processing failed',
        },
      });
    }

    return {
      candidateId: candidate.id,
      storageKey,
      processingStatus: candidate.resumeProcessingStatus,
    };
  }

  static async processResume(
    candidateId: string,
    pdfBuffer: Buffer
  ): Promise<void> {
    const candidate = await prisma.candidate.findUnique({
      where: { id: candidateId },
    });

    if (!candidate) {
      throw new Error('Candidate not found');
    }

    // Mark as processing
    await prisma.candidate.update({
      where: { id: candidateId },
      data: {
        resumeProcessingStatus: ResumeProcessingStatus.processing,
      },
    });

    try {
      // Extract fields from PDF
      const fields: ExtractedFields = await ResumeExtractionService.extractFromPDF(pdfBuffer);

      // Update candidate with extracted values (only if not already manually set)
      // Manual corrections are preserved - extraction won't overwrite manually edited values
      await prisma.candidate.update({
        where: { id: candidateId },
        data: {
          fullName: fields.fullName ?? candidate.fullName,
          email: fields.email ?? candidate.email,
          phone: fields.phone ?? candidate.phone,
          skills: fields.skills,
          jobFamily: fields.jobFamily ?? candidate.jobFamily,
          extractionConfidence: fields.confidence,
          resumeProcessingStatus: ResumeProcessingStatus.completed,
          resumeProcessingError: null,
        },
      });

      logger.info(`Resume processing completed for candidate: ${candidateId}`);
    } catch (error) {
      logger.error(`Resume processing failed for candidate: ${candidateId}`, error);
      await prisma.candidate.update({
        where: { id: candidateId },
        data: {
          resumeProcessingStatus: ResumeProcessingStatus.failed,
          resumeProcessingError: error instanceof Error ? error.message : 'Processing failed',
        },
      });
      throw error;
    }
  }

  static async getResumeStatus(candidateId: string) {
    const candidate = await prisma.candidate.findUnique({
      where: { id: candidateId },
      select: {
        id: true,
        resumeStorageKey: true,
        resumeFilename: true,
        resumeProcessingStatus: true,
        resumeProcessingError: true,
        extractionConfidence: true,
        fullName: true,
        email: true,
        phone: true,
        skills: true,
        jobFamily: true,
      },
    });

    if (!candidate) {
      throw new Error('Candidate not found');
    }

    return candidate;
  }

  static async getResumeFile(candidateId: string) {
    const candidate = await prisma.candidate.findUnique({
      where: { id: candidateId },
      select: {
        id: true,
        resumeStorageKey: true,
        resumeFilename: true,
      },
    });

    if (!candidate || !candidate.resumeStorageKey) {
      throw new Error('Resume file not found');
    }

    const s3Service = getS3Service();
    const buffer = await s3Service.getFile(candidate.resumeStorageKey);
    const signedUrl = await s3Service.getSignedUrl(candidate.resumeStorageKey);

    return {
      buffer,
      filename: candidate.resumeFilename,
      signedUrl,
    };
  }

  static async reprocessResume(candidateId: string, pdfBuffer?: Buffer) {
    const candidate = await prisma.candidate.findUnique({
      where: { id: candidateId },
    });

    if (!candidate) {
      throw new Error('Candidate not found');
    }

    if (!candidate.resumeStorageKey) {
      throw new Error('No resume file to reprocess');
    }

    // If no buffer provided, download existing file from storage
    let buffer = pdfBuffer;
    if (!buffer) {
      const s3Service = getS3Service();
      buffer = await s3Service.getFile(candidate.resumeStorageKey);
    }

    // Process the resume
    await this.processResume(candidateId, buffer);

    return await this.getResumeStatus(candidateId);
  }

  static async correctExtractedValues(
    candidateId: string,
    updates: {
      fullName?: string;
      email?: string;
      phone?: string;
      skills?: string[];
      jobFamily?: string;
    }
  ) {
    const candidate = await prisma.candidate.findUnique({
      where: { id: candidateId },
    });

    if (!candidate) {
      throw new Error('Candidate not found');
    }

    // Manual corrections are preserved - extraction won't overwrite these
    const updated = await prisma.candidate.update({
      where: { id: candidateId },
      data: {
        fullName: updates.fullName ?? candidate.fullName,
        email: updates.email ?? candidate.email,
        phone: updates.phone ?? candidate.phone,
        skills: updates.skills ?? candidate.skills,
        jobFamily: updates.jobFamily ?? candidate.jobFamily,
      },
    });

    logger.info(`Candidate values manually corrected: ${candidateId}`);
    return updated;
  }
}

export default ResumeService;
