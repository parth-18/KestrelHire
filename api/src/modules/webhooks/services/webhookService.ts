import crypto from 'crypto';
import { PrismaClient } from '@prisma/client';
import axios from 'axios';
import logger from '../../../utils/logger';

const prisma = new PrismaClient();

export interface WebhookEvent {
  event: string;
  applicationId?: string;
  jobId?: string;
  previousStage?: string;
  currentStage?: string;
  timestamp?: Date;
}

export interface WebhookDeliveryResult {
  success: boolean;
  status: 'succeeded' | 'failed';
  responseCode?: number;
  error?: string;
}

export class WebhookService {
  /**
   * Register a new webhook for an organisation
   */
  static async registerWebhook(
    organisationId: string,
    url: string,
    events: string[],
    secret?: string,
    isActive: boolean = true
  ) {
    try {
      const webhook = await prisma.webhook.create({
        data: {
          organisationId,
          url,
          secret,
          events,
          isActive,
        },
      });

      logger.info(`Webhook registered: ${webhook.id} for organisation ${organisationId}`);
      return webhook;
    } catch (error) {
      logger.error('Register webhook error:', error);
      throw error;
    }
  }

  /**
   * Get all webhooks for an organisation
   */
  static async getWebhooks(organisationId: string) {
    return await prisma.webhook.findMany({
      where: { organisationId },
      orderBy: { createdAt: 'desc' },
      include: {
        _count: {
          select: { webhookDeliveries: true },
        },
      },
    });
  }

  /**
   * Update a webhook
   */
  static async updateWebhook(
    webhookId: string,
    organisationId: string,
    updates: {
      url?: string;
      events?: string[];
      isActive?: boolean;
      secret?: string;
    }
  ) {
    const webhook = await prisma.webhook.findFirst({
      where: { id: webhookId, organisationId },
    });

    if (!webhook) {
      throw new Error('Webhook not found');
    }

    return await prisma.webhook.update({
      where: { id: webhookId },
      data: updates,
    });
  }

  /**
   * Delete a webhook
   */
  static async deleteWebhook(webhookId: string, organisationId: string) {
    const webhook = await prisma.webhook.findFirst({
      where: { id: webhookId, organisationId },
    });

    if (!webhook) {
      throw new Error('Webhook not found');
    }

    return await prisma.webhook.delete({
      where: { id: webhookId },
    });
  }

  /**
   * Get webhook deliveries
   */
  static async getWebhookDeliveries(
    webhookId: string,
    organisationId: string,
    page = 1,
    limit = 50
  ) {
    const webhook = await prisma.webhook.findFirst({
      where: { id: webhookId, organisationId },
    });

    if (!webhook) {
      throw new Error('Webhook not found');
    }

    const skip = (page - 1) * limit;

    const [deliveries, total] = await Promise.all([
      prisma.webhookDelivery.findMany({
        where: { webhookId, organisationId },
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
      }),
      prisma.webhookDelivery.count({
        where: { webhookId, organisationId },
      }),
    ]);

    return { deliveries, pagination: { total, page, limit, totalPages: Math.ceil(total / limit) } };
  }

  /**
   * Emit a webhook event to all subscribed webhooks for an organisation
   * Webhook failure must not roll back or block the application operation
   */
  static async emitEvent(
    organisationId: string,
    event: WebhookEvent
  ): Promise<void> {
    // Find active webhooks for this organisation, then filter by subscribed event
    const activeWebhooks = await prisma.webhook.findMany({
      where: {
        organisationId,
        isActive: true,
      },
    });

    const webhooks = activeWebhooks.filter(
      (w) => Array.isArray(w.events) && (w.events as string[]).includes(event.event)
    );

    if (webhooks.length === 0) {
      return; // No webhooks subscribed to this event
    }

    // Build payload (excluding sensitive data)
    const payload = {
      event: event.event,
      timestamp: event.timestamp || new Date(),
      organisationId,
      applicationId: event.applicationId,
      jobId: event.jobId,
      ...(event.previousStage !== undefined && { previousStage: event.previousStage }),
      ...(event.currentStage !== undefined && { currentStage: event.currentStage }),
    };

    // Deliver to all subscribed webhooks (fire and forget - don't block)
    for (const webhook of webhooks) {
      this.deliverWebhook(webhook, event.event, payload).catch((err) => {
        logger.error(`Webhook delivery error for ${webhook.id}:`, err);
      });
    }
  }

  /**
   * Deliver a webhook to a single endpoint with retry logic
   */
  static async deliverWebhook(
    webhook: any,
    event: string,
    payload: any
  ): Promise<WebhookDeliveryResult> {
    const maxRetries = 3;
    const retryDelayMs = 5000; // 5 seconds

    // Create delivery record
    const delivery = await prisma.webhookDelivery.create({
      data: {
        organisationId: webhook.organisationId,
        webhookId: webhook.id,
        event,
        payload,
        status: 'pending',
        attemptCount: 1,
      },
    });

    let lastError: string | null = null;
    let responseCode: number | null = null;
    let success = false;

    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      try {
        const headers: Record<string, string> = {
          'Content-Type': 'application/json',
          'User-Agent': 'Kestrel-Hire-Webhook/1.0',
        };

        // Add HMAC signature if secret is configured
        if (webhook.secret) {
          const signature = crypto
            .createHmac('sha256', webhook.secret)
            .update(JSON.stringify(payload))
            .digest('hex');
          headers['X-Kestrel-Signature'] = `sha256=${signature}`;
        }

        const response = await axios.post(webhook.url, payload, {
          headers,
          timeout: 10000, // 10 second timeout
        });

        responseCode = response.status;
        success = response.status >= 200 && response.status < 300;

        if (success) {
          await prisma.webhookDelivery.update({
            where: { id: delivery.id },
            data: {
              status: 'succeeded',
              responseCode,
              attemptCount: attempt,
              updatedAt: new Date(),
            },
          });

          return { success: true, status: 'succeeded', responseCode };
        }
      } catch (error: any) {
        lastError = error instanceof Error ? error.message : 'Unknown error';
        responseCode = error.response?.status || null;

        logger.warn(`Webhook delivery attempt ${attempt}/${maxRetries} failed for ${webhook.id}: ${lastError}`);

        // Wait before retry (except on last attempt)
        if (attempt < maxRetries) {
          await new Promise((resolve) => setTimeout(resolve, retryDelayMs * attempt));
        }
      }
    }

    // All attempts failed
    const nextRetryAt = new Date(Date.now() + retryDelayMs * maxRetries);

    await prisma.webhookDelivery.update({
      where: { id: delivery.id },
      data: {
        status: 'failed',
        responseCode,
        attemptCount: maxRetries,
        lastError,
        nextRetryAt,
        updatedAt: new Date(),
      },
    });

    logger.error(`Webhook delivery failed after ${maxRetries} attempts for ${webhook.id}: ${lastError}`);

    return {
      success: false,
      status: 'failed',
      responseCode: responseCode ?? undefined,
      error: lastError ?? undefined,
    };
  }

  /**
   * Retry failed webhook deliveries
   * Called by worker service
   */
  static async retryFailedDeliveries(organisationId?: string) {
    const now = new Date();

    const failedDeliveries = await prisma.webhookDelivery.findMany({
      where: {
        ...(organisationId ? { organisationId } : {}),
        status: 'failed',
        nextRetryAt: {
          lte: now,
        },
        attemptCount: {
          lt: 5, // Max 5 total attempts
        },
      },
      include: {
        webhook: true,
      },
    });

    const results = [];

    for (const delivery of failedDeliveries) {
      if (!delivery.webhook) continue;

      const result = await this.deliverWebhook(
        delivery.webhook,
        delivery.event,
        delivery.payload
      );

      results.push({
        deliveryId: delivery.id,
        webhookId: delivery.webhookId,
        ...result,
      });
    }

    return results;
  }
}

export default WebhookService;
