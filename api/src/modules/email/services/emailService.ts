import nodemailer from 'nodemailer';
import logger from '../../../utils/logger';

export interface EmailOptions {
  to: string;
  subject: string;
  html: string;
  text?: string;
}

export interface EmailResult {
  success: boolean;
  messageId?: string;
  error?: string;
}

export class EmailService {
  private transporter: nodemailer.Transporter | null = null;
  private initialized = false;

  /**
   * Initialize the email transporter with SMTP configuration
   * Uses Mailpit for local development
   */
  private async init() {
    if (this.initialized) return;

    try {
      this.transporter = nodemailer.createTransport({
        host: process.env.SMTP_HOST || 'mailpit',
        port: parseInt(process.env.SMTP_PORT || '1025', 10),
        secure: false, // Mailpit doesn't use TLS
        tls: {
          rejectUnauthorized: false,
        },
      });

      // Verify connection
      await this.transporter.verify();
      logger.info('✅ Email service initialized (SMTP)');

      this.initialized = true;
    } catch (error) {
      logger.warn('⚠️ Email service initialization failed - emails will be logged but not sent', error);
      this.initialized = true; // Mark as initialized to avoid repeated failures
    }
  }

  /**
   * Send an email
   * Email failures are non-fatal - logged but don't break core operations
   */
  async sendEmail(options: EmailOptions): Promise<EmailResult> {
    await this.init();

    if (!this.transporter) {
      return {
        success: false,
        error: 'Email transporter not available',
      };
    }

    try {
      const info = await this.transporter.sendMail({
        from: process.env.SMTP_FROM || 'noreply@kestrel-hire.test',
        to: options.to,
        subject: options.subject,
        html: options.html,
        text: options.text,
      });

      logger.info(`📧 Email sent: ${options.subject} to ${options.to}`, {
        messageId: info.messageId,
      });

      return {
        success: true,
        messageId: info.messageId,
      };
    } catch (error) {
      // Email failure must not break core application operations
      logger.error(`❌ Email failed: ${options.subject} to ${options.to}`, error);

      return {
        success: false,
        error: error instanceof Error ? error.message : 'Email sending failed',
      };
    }
  }

  /**
   * Send interviewer assignment notification email
   */
  async sendAssignmentEmail(options: {
    interviewerEmail: string;
    interviewerName: string;
    candidateName: string;
    jobTitle: string;
    stage: string;
    applicationLink: string;
  }): Promise<EmailResult> {
    const html = `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <style>
          body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
          .container { max-width: 600px; margin: 0 auto; padding: 20px; }
          .header { background: #2563eb; color: white; padding: 20px; border-radius: 8px 8px 0 0; }
          .content { background: #f8fafc; padding: 20px; border-radius: 0 0 8px 8px; border: 1px solid #e2e8f0; }
          .button { display: inline-block; background: #2563eb; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; margin-top: 16px; }
          .details { background: white; padding: 16px; border-radius: 6px; margin: 16px 0; }
        </style>
      </head>
      <body>
        <div class="container">
          <div class="header">
            <h1>New Interview Assignment</h1>
          </div>
          <div class="content">
            <p>Hello ${options.interviewerName},</p>
            <p>You have been assigned to interview a candidate for a position at our organisation.</p>
            
            <div class="details">
              <p><strong>Candidate:</strong> ${options.candidateName}</p>
              <p><strong>Position:</strong> ${options.jobTitle}</p>
              <p><strong>Stage:</strong> ${options.stage}</p>
            </div>

            <a href="${options.applicationLink}" class="button">View Application</a>
            
            <p style="margin-top: 24px; font-size: 14px; color: #666;">
              This is an automated notification from Kestrel Hire. Please do not reply to this email.
            </p>
          </div>
        </div>
      </body>
      </html>
    `;

    return this.sendEmail({
      to: options.interviewerEmail,
      subject: `New Interview Assignment: ${options.candidateName} - ${options.jobTitle}`,
      html,
      text: `Hello ${options.interviewerName},\n\nYou have been assigned to interview ${options.candidateName} for the position ${options.jobTitle} (Stage: ${options.stage}).\n\nView application: ${options.applicationLink}\n\nThis is an automated notification from Kestrel Hire.`,
    });
  }

  /**
   * Send daily interviewer summary email
   * Applications assigned to interviewer awaiting feedback
   */
  async sendInterviewerSummaryEmail(options: {
    interviewerEmail: string;
    interviewerName: string;
    applications: Array<{
      candidateName: string;
      jobTitle: string;
      assignmentDate: Date;
      applicationLink: string;
    }>;
    localDate: string;
  }): Promise<EmailResult> {
    const appList = options.applications.map((app) => `
      <li>
        <strong>${app.candidateName}</strong> - ${app.jobTitle}<br>
        Assigned: ${new Date(app.assignmentDate).toLocaleDateString()}<br>
        <a href="${app.applicationLink}">View Application</a>
      </li>
    `).join('');

    const html = `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <style>
          body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
          .container { max-width: 600px; margin: 0 auto; padding: 20px; }
          .header { background: #7c3aed; color: white; padding: 20px; border-radius: 8px 8px 0 0; }
          .content { background: #f8fafc; padding: 20px; border-radius: 0 0 8px 8px; border: 1px solid #e2e8f0; }
          .button { display: inline-block; background: #7c3aed; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; margin-top: 16px; }
          ul { padding-left: 20px; }
        </style>
      </head>
      <body>
        <div class="container">
          <div class="header">
            <h1>Daily Interview Summary</h1>
            <p>${options.localDate}</p>
          </div>
          <div class="content">
            <p>Hello ${options.interviewerName},</p>
            <p>You have ${options.applications.length} application(s) awaiting your feedback:</p>
            
            <ul>
              ${appList}
            </ul>
            
            <p style="margin-top: 24px; font-size: 14px; color: #666;">
              This is an automated daily summary from Kestrel Hire.
            </p>
          </div>
        </div>
      </body>
      </html>
    `;

    return this.sendEmail({
      to: options.interviewerEmail,
      subject: `Daily Interview Summary - ${options.localDate} (${options.applications.length} pending)`,
      html,
      text: `Hello ${options.interviewerName},\n\nYou have ${options.applications.length} application(s) awaiting your feedback:\n\n${options.applications.map((a, i) => `${i + 1}. ${a.candidateName} - ${a.jobTitle} (Assigned: ${new Date(a.assignmentDate).toLocaleDateString()})`).join('\n')}\n\nThis is an automated daily summary from Kestrel Hire.`,
    });
  }

  /**
   * Send daily recruiter stale application summary email
   */
  async sendRecruiterStaleSummaryEmail(options: {
    recruiterEmail: string;
    recruiterName: string;
    applications: Array<{
      candidateName: string;
      jobTitle: string;
      currentStage: string;
      businessDaysSinceChange: number;
      applicationLink: string;
    }>;
    localDate: string;
  }): Promise<EmailResult> {
    const appList = options.applications.map((app) => `
      <li>
        <strong>${app.candidateName}</strong> - ${app.jobTitle}<br>
        Stage: ${app.currentStage}<br>
        Stale for: ${app.businessDaysSinceChange} business day(s)<br>
        <a href="${app.applicationLink}">View Application</a>
      </li>
    `).join('');

    const html = `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <style>
          body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
          .container { max-width: 600px; margin: 0 auto; padding: 20px; }
          .header { background: #dc2626; color: white; padding: 20px; border-radius: 8px 8px 0 0; }
          .content { background: #f8fafc; padding: 20px; border-radius: 0 0 8px 8px; border: 1px solid #e2e8f0; }
          ul { padding-left: 20px; }
        </style>
      </head>
      <body>
        <div class="container">
          <div class="header">
            <h1>Stale Application Summary</h1>
            <p>${options.localDate}</p>
          </div>
          <div class="content">
            <p>Hello ${options.recruiterName},</p>
            <p>You have ${options.applications.length} stale application(s) that haven't changed stage in ${options.applications.length > 0 ? '5+' : '0'} business day(s):</p>
            
            <ul>
              ${appList}
            </ul>
            
            <p style="margin-top: 24px; font-size: 14px; color: #666;">
              This is an automated daily summary from Kestrel Hire.
            </p>
          </div>
        </div>
      </body>
      </html>
    `;

    return this.sendEmail({
      to: options.recruiterEmail,
      subject: `Stale Application Summary - ${options.localDate} (${options.applications.length} stale)`,
      html,
      text: `Hello ${options.recruiterName},\n\nYou have ${options.applications.length} stale application(s):\n\n${options.applications.map((a, i) => `${i + 1}. ${a.candidateName} - ${a.jobTitle} (${a.currentStage}, ${a.businessDaysSinceChange} business days stale)`).join('\n')}\n\nThis is an automated daily summary from Kestrel Hire.`,
    });
  }
}

// Singleton instance
let emailService: EmailService | null = null;

export function getEmailService(): EmailService {
  if (!emailService) {
    emailService = new EmailService();
  }
  return emailService;
}

export default getEmailService;
