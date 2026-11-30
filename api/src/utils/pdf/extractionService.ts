import pdfParse from 'pdf-parse';
import { spawn } from 'child_process';
import logger from '../../utils/logger';

function extractTextWithPoppler(pdfBuffer: Buffer): Promise<string> {
  return new Promise((resolve, reject) => {
    const process = spawn('pdftotext', ['-layout', '-', '-']);
    const chunks: Buffer[] = [];
    let errorOutput = '';
    process.stdout.on('data', (chunk: Buffer) => chunks.push(chunk));
    process.stderr.on('data', (chunk: Buffer) => { errorOutput += chunk.toString(); });
    process.on('error', reject);
    process.on('close', (code) => {
      if (code !== 0) {
        reject(new Error(errorOutput.trim() || `pdftotext exited with code ${code}`));
        return;
      }
      resolve(Buffer.concat(chunks).toString('utf8'));
    });
    process.stdin.end(pdfBuffer);
  });
}

// Supported skills by job family
const SUPPORTED_SKILLS = {
  Engineering: [
    'TypeScript',
    'JavaScript',
    'Node.js',
    'React',
    'Python',
    'Java',
    'SQL',
    'AWS',
    'Docker',
  ],
  Sales: [
    'Salesforce',
    'CRM',
    'Negotiation',
    'Account management',
    'Lead generation',
  ],
  Design: [
    'Figma',
    'Sketch',
    'UX research',
    'Prototyping',
    'Illustrator',
  ],
  Operations: [
    'Logistics',
    'Supply chain',
    'Excel',
    'Process improvement',
    'Procurement',
  ],
};

// Confidence score calculation helpers
function calculateEmailConfidence(email: string | null): number {
  if (!email) return 0;
  const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
  return emailRegex.test(email.trim()) ? 0.95 : 0.5;
}

function calculatePhoneConfidence(phone: string | null): number {
  if (!phone) return 0;
  const phoneRegex = /^[\+]?[(]?[0-9]{3}[)]?[-\s\.]?[0-9]{3}[-\s\.]?[0-9]{4,6}$/;
  return phoneRegex.test(phone.trim()) ? 0.9 : 0.5;
}

function calculateNameConfidence(name: string | null, text: string): number {
  if (!name) return 0;
  // Check if name appears in text and looks like a name (2+ words, capitalized)
  const words = name.trim().split(/\s+/);
  if (words.length < 2) return 0.5;

  const namePattern = /^[A-Z][a-z]+ [A-Z][a-z]+/;
  if (!namePattern.test(name.trim())) return 0.6;

  const appearsInText = text.toLowerCase().includes(name.toLowerCase());
  return appearsInText ? 0.9 : 0.7;
}

function calculateSkillsConfidence(
  foundSkills: string[],
  allSkills: string[]
): number {
  if (allSkills.length === 0) return 0;
  if (foundSkills.length === 0) return 0.1;
  return Math.min(0.95, 0.5 + foundSkills.length / allSkills.length * 0.45);
}

function calculateJobFamilyConfidence(
  familyScores: Record<string, number>,
  suggestedFamily: string
): number {
  const scores = Object.values(familyScores);
  const maxScore = Math.max(...scores);
  const totalScore = scores.reduce((a, b) => a + b, 0);

  if (totalScore === 0) return 0.1;

  const confidence = maxScore / totalScore;
  return Math.min(0.95, Math.max(0.1, confidence));
}

export interface ExtractedFields {
  fullName: string | null;
  email: string | null;
  phone: string | null;
  skills: string[];
  jobFamily: string | null;
  confidence: {
    fullName: number;
    email: number;
    phone: number;
    skills: number;
    jobFamily: number;
  };
}

export interface ProcessingResult {
  candidateId: string;
  fields: ExtractedFields;
  processingStatus: 'completed' | 'failed';
  error?: string;
}

export class ResumeExtractionService {
  // Extract text from PDF buffer
  static async extractText(pdfBuffer: Buffer): Promise<string> {
    try {
      const data = await pdfParse(pdfBuffer);
      return data.text;
    } catch (error) {
      logger.warn({ error }, 'Primary PDF parser failed; trying Poppler');
      try {
        const text = await extractTextWithPoppler(pdfBuffer);
        logger.warn('PDF text was recovered with Poppler');
        return text;
      } catch (fallbackError) {
        logger.error({ error: fallbackError }, 'Poppler PDF text extraction failed');
        throw new Error('Failed to extract text from PDF');
      }
    }
  }

  // Validate PDF file signature (magic bytes)
  static isValidPDF(buffer: Buffer): boolean {
    // PDF files start with %PDF-
    const header = buffer.slice(0, 5).toString('ascii');
    return header === '%PDF-';
  }

  // Extract candidate name from text (heuristic: look for capitalized words at start)
  static extractName(text: string): string | null {
    const lines = text.split('\n').filter((line) => line.trim().length > 0);

    // Look for name-like pattern in first few lines
    for (let i = 0; i < Math.min(lines.length, 10); i++) {
      const line = lines[i].trim();
      // Match patterns like "John Doe" or "JOHN DOE"
      const nameMatch = line.match(/^([A-Z][a-z]+(?:\s+[A-Z][a-z]+){1,3})$/);
      if (nameMatch && line.length < 50) {
        return nameMatch[1];
      }
    }

    return null;
  }

  // Extract email from text
  static extractEmail(text: string): string | null {
    const emailRegex = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
    const matches = text.match(emailRegex);
    return matches ? matches[0] : null;
  }

  // Extract phone from text
  static extractPhone(text: string): string | null {
    const phoneRegex = /[\+]?[(]?[0-9]{3}[)]?[-\s\.]?[0-9]{3}[-\s\.]?[0-9]{4,6}/g;
    const matches = text.match(phoneRegex);
    return matches ? matches[0] : null;
  }

  // Detect skills from text against supported skill list
  static detectSkills(text: string): string[] {
    const normalizedText = text.toLowerCase();
    const foundSkills: string[] = [];

    for (const [family, skills] of Object.entries(SUPPORTED_SKILLS)) {
      for (const skill of skills) {
        if (normalizedText.includes(skill.toLowerCase())) {
          if (!foundSkills.includes(skill)) {
            foundSkills.push(skill);
          }
        }
      }
    }

    return foundSkills;
  }

  // Suggest job family based on skill matches
  static suggestJobFamily(
    skills: string[],
    text: string
  ): { family: string | null; confidence: number; scores: Record<string, number> } {
    const normalizedText = text.toLowerCase();
    const familyScores: Record<string, number> = {};

    for (const [family, skills] of Object.entries(SUPPORTED_SKILLS)) {
      let score = 0;
      for (const skill of skills) {
        if (normalizedText.includes(skill.toLowerCase())) {
          score += 1;
        }
      }
      familyScores[family] = score;
    }

    const maxScore = Math.max(...Object.values(familyScores));
    const suggestedFamily =
      maxScore > 0
        ? (Object.entries(familyScores).find(([, s]) => s === maxScore)?.[0] ||
          null)
        : null;

    return {
      family: suggestedFamily,
      confidence: calculateJobFamilyConfidence(familyScores, suggestedFamily || ''),
      scores: familyScores,
    };
  }

  // Main extraction method
  static async extractFromPDF(
    pdfBuffer: Buffer
  ): Promise<ExtractedFields> {
    const text = await this.extractText(pdfBuffer);

    const fullName = this.extractName(text);
    const email = this.extractEmail(text);
    const phone = this.extractPhone(text);
    const skills = this.detectSkills(text);
    const { family, confidence: jobFamilyConfidence, scores } =
      this.suggestJobFamily(skills, text);

    const fields: ExtractedFields = {
      fullName,
      email,
      phone,
      skills,
      jobFamily: family,
      confidence: {
        fullName: calculateNameConfidence(fullName, text),
        email: calculateEmailConfidence(email),
        phone: calculatePhoneConfidence(phone),
        skills: calculateSkillsConfidence(skills, Object.values(SUPPORTED_SKILLS).flat()),
        jobFamily: jobFamilyConfidence,
      },
    };

    logger.info('Résumé extraction completed', {
      hasName: !!fullName,
      hasEmail: !!email,
      hasPhone: !!phone,
      skillsCount: skills.length,
      jobFamily: family,
    });

    return fields;
  }
}

export default ResumeExtractionService;
