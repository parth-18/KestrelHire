import crypto from 'crypto';
import axios from 'axios';

// Mock PrismaClient before importing services
const mockPrisma = {
  webhook: {
    create: jest.fn(),
    findMany: jest.fn(),
    findFirst: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
  },
  webhookDelivery: {
    create: jest.fn(),
    update: jest.fn(),
    findMany: jest.fn(),
    count: jest.fn(),
  },
  application: {
    findFirst: jest.fn(),
    findUnique: jest.fn(),
    findMany: jest.fn(),
    update: jest.fn(),
  },
  applicationStageHistory: {
    create: jest.fn(),
  },
  auditLog: {
    create: jest.fn(),
  },
  feedback: {
    findFirst: jest.fn(),
  },
  interviewAssignment: {
    findFirst: jest.fn(),
    findMany: jest.fn(),
    updateMany: jest.fn(),
    create: jest.fn(),
  },
  user: {
    findFirst: jest.fn(),
    findUnique: jest.fn(),
    findMany: jest.fn(),
  },
  notification: {
    create: jest.fn(),
    findMany: jest.fn(),
  },
  $transaction: jest.fn(),
};

jest.mock('@prisma/client', () => {
  const actual = jest.requireActual('@prisma/client');
  return {
    ...actual,
    PrismaClient: jest.fn(() => mockPrisma),
  };
});

jest.mock('axios');
const mockedAxios = axios as jest.Mocked<typeof axios>;

const mockSendAssignmentEmail = jest.fn();
const mockSendInterviewerSummaryEmail = jest.fn();
const mockSendRecruiterStaleSummaryEmail = jest.fn();

jest.mock('../../modules/email/services/emailService', () => ({
  getEmailService: () => ({
    sendAssignmentEmail: mockSendAssignmentEmail,
    sendInterviewerSummaryEmail: mockSendInterviewerSummaryEmail,
    sendRecruiterStaleSummaryEmail: mockSendRecruiterStaleSummaryEmail,
  }),
}));

import { WebhookController } from '../../modules/webhooks/controllers/webhookController';
import { WebhookService } from '../../modules/webhooks/services/webhookService';
import { WorkflowService } from '../../modules/workflow/services/workflowService';
import { InterviewService } from '../../modules/interviews/services/interviewService';
import { NotificationService } from '../../modules/notifications/services/notificationService';
import { ApplicationStage, Role } from '@prisma/client';

function createMockRes() {
  const res: any = {};
  res.status = jest.fn().mockReturnValue(res);
  res.json = jest.fn().mockReturnValue(res);
  return res;
}

describe('Milestone 9: Email & Webhook Integrations', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('WebhookController validation and tenant isolation', () => {
    it('rejects invalid webhook URL with 400', async () => {
      const req: any = {
        organisationId: 'org-1',
        body: { url: 'not-a-valid-url', events: ['application.stage_changed'] },
      };
      const res = createMockRes();

      await WebhookController.createWebhook(req, res);

      expect(res.status).toHaveBeenCalledWith(400);
      expect(res.json).toHaveBeenCalledWith({ error: 'A valid http(s) URL is required' });
    });

    it('rejects unsupported webhook events with 400', async () => {
      const req: any = {
        organisationId: 'org-1',
        body: { url: 'https://example.com/hook', events: ['invalid.event'] },
      };
      const res = createMockRes();

      await WebhookController.createWebhook(req, res);

      expect(res.status).toHaveBeenCalledWith(400);
      expect(res.json).toHaveBeenCalledWith({ error: 'Invalid events: invalid.event' });
    });

    it('returns 404 when fetching deliveries for a cross-tenant webhook', async () => {
      mockPrisma.webhook.findFirst.mockResolvedValueOnce(null);

      const req: any = {
        organisationId: 'org-1',
        params: { webhookId: 'wh-other-org' },
        query: {},
      };
      const res = createMockRes();

      await WebhookController.getWebhookDeliveries(req, res);

      expect(mockPrisma.webhook.findFirst).toHaveBeenCalledWith({
        where: { id: 'wh-other-org', organisationId: 'org-1' },
      });
      expect(res.status).toHaveBeenCalledWith(404);
    });
  });

  describe('WebhookService delivery and signing', () => {
    it('delivers signed webhook payload without sensitive fields', async () => {
      const secret = 'super-secret-key';
      const webhook = {
        id: 'wh-1',
        organisationId: 'org-1',
        url: 'https://example.com/webhook',
        secret,
        events: ['application.stage_changed'],
        isActive: true,
      };

      mockPrisma.webhook.findMany.mockResolvedValueOnce([webhook]);
      mockPrisma.webhookDelivery.create.mockResolvedValueOnce({ id: 'del-1' });
      mockPrisma.webhookDelivery.update.mockResolvedValueOnce({ id: 'del-1', status: 'succeeded' });
      mockedAxios.post.mockResolvedValueOnce({ status: 200, data: { ok: true } });

      await WebhookService.emitEvent('org-1', {
        event: 'application.stage_changed',
        applicationId: 'app-1',
        jobId: 'job-1',
        previousStage: 'applied',
        currentStage: 'screening',
      });

      // Wait for fire-and-forget promise
      await new Promise((r) => setTimeout(r, 20));

      expect(mockedAxios.post).toHaveBeenCalledTimes(1);
      const [calledUrl, sentPayload, config] = mockedAxios.post.mock.calls[0];
      expect(calledUrl).toBe('https://example.com/webhook');
      expect(sentPayload).toMatchObject({
        event: 'application.stage_changed',
        organisationId: 'org-1',
        applicationId: 'app-1',
        jobId: 'job-1',
        previousStage: 'applied',
        currentStage: 'screening',
      });
      expect((sentPayload as any).governmentId).toBeUndefined();
      expect((sentPayload as any).governmentIdEncrypted).toBeUndefined();

      const expectedSig = crypto
        .createHmac('sha256', secret)
        .update(JSON.stringify(sentPayload))
        .digest('hex');
      expect(config?.headers?.['X-Kestrel-Signature']).toBe(`sha256=${expectedSig}`);
    });
  });

  describe('WorkflowService webhook emission', () => {
    it('emits application.stage_changed and application.hired on transition to hired', async () => {
      mockPrisma.application.findFirst.mockResolvedValueOnce({
        id: 'app-1',
        organisationId: 'org-1',
        jobId: 'job-1',
        currentStage: ApplicationStage.offer,
        assignments: [],
      });
      mockPrisma.$transaction.mockImplementationOnce(async (cb: any) =>
        cb({
          application: {
            update: jest.fn().mockResolvedValue({
              id: 'app-1',
              jobId: 'job-1',
              currentStage: ApplicationStage.hired,
            }),
          },
          applicationStageHistory: {
            create: jest.fn().mockResolvedValue({ id: 'hist-1' }),
          },
          auditLog: {
            create: jest.fn().mockResolvedValue({ id: 'audit-1' }),
          },
        })
      );

      const emitSpy = jest.spyOn(WebhookService, 'emitEvent').mockRejectedValue(new Error('Webhook down'));

      const result = await WorkflowService.transitionStage(
        'app-1',
        ApplicationStage.hired,
        'user-1',
        undefined,
        'org-1'
      );

      // Stage change must succeed even if webhook fails
      expect(result.success).toBe(true);
      expect(emitSpy).toHaveBeenCalledTimes(2);
      expect(emitSpy).toHaveBeenNthCalledWith(
        1,
        'org-1',
        expect.objectContaining({
          event: 'application.stage_changed',
          applicationId: 'app-1',
          previousStage: ApplicationStage.offer,
          currentStage: ApplicationStage.hired,
        })
      );
      expect(emitSpy).toHaveBeenNthCalledWith(
        2,
        'org-1',
        expect.objectContaining({
          event: 'application.hired',
          applicationId: 'app-1',
        })
      );

      emitSpy.mockRestore();
    });
  });

  describe('InterviewService assignment notification', () => {
    it('sends assignment notification without failing assignment when email fails', async () => {
      mockPrisma.application.findFirst.mockResolvedValueOnce({
        id: 'app-1',
        organisationId: 'org-1',
        assignments: [],
      });
      mockPrisma.user.findFirst.mockResolvedValueOnce({
        id: 'int-1',
        fullName: 'Jane Interviewer',
        role: Role.interviewer,
        organisationId: 'org-1',
      });
      mockPrisma.$transaction.mockImplementationOnce(async (cb: any) =>
        cb({
          interviewAssignment: {
            updateMany: jest.fn(),
            create: jest.fn().mockResolvedValue({ id: 'assign-1', interviewerId: 'int-1' }),
          },
          auditLog: {
            create: jest.fn(),
          },
        })
      );

      const notifySpy = jest
        .spyOn(NotificationService, 'sendAssignmentNotification')
        .mockRejectedValueOnce(new Error('SMTP down'));

      const result = await InterviewService.assignInterviewer('app-1', 'int-1', 'rec-1', 'org-1');

      expect(result.success).toBe(true);
      expect(notifySpy).toHaveBeenCalledWith('int-1', 'app-1', 'org-1');

      notifySpy.mockRestore();
    });
  });

  describe('NotificationService summaries and deduplication', () => {
    it('prevents duplicate interviewer summary emails on the same local date', async () => {
      const todayUtc = new Date().toISOString().slice(0, 10);
      mockPrisma.user.findMany.mockResolvedValueOnce([
        {
          id: 'int-1',
          email: 'int@acme.test',
          fullName: 'Int One',
          timezone: 'UTC',
          organisationId: 'org-1',
          organisation: { timezone: 'UTC' },
        },
      ]);
      mockPrisma.notification.findMany.mockResolvedValueOnce([
        { payload: { date: todayUtc } },
      ]);

      const res = await NotificationService.sendDailyInterviewerSummaries({
        organisationId: 'org-1',
        respectScheduleWindow: false,
      });

      expect(res.sent).toBe(0);
      expect(mockSendInterviewerSummaryEmail).not.toHaveBeenCalled();
    });

    it('triggers organisation-scoped summaries for Admin manual trigger', async () => {
      mockPrisma.user.findMany.mockResolvedValueOnce([]); // interviewers
      mockPrisma.user.findMany.mockResolvedValueOnce([]); // recruiters

      const res = await NotificationService.triggerSummaryEmails('org-1', 'admin-1', 'all');

      expect(res.success).toBe(true);
      expect(mockPrisma.user.findMany).toHaveBeenNthCalledWith(
        1,
        expect.objectContaining({
          where: { role: 'interviewer', isActive: true, organisationId: 'org-1' },
        })
      );
      expect(mockPrisma.user.findMany).toHaveBeenNthCalledWith(
        2,
        expect.objectContaining({
          where: { role: 'recruiter', isActive: true, organisationId: 'org-1' },
        })
      );
    });
  });
});
