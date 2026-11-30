import { PrismaClient } from '@prisma/client';
import crypto from 'crypto';
import axios from 'axios';
import logger from '../../utils/logger';

const prisma = new PrismaClient();

export interface WebhookDeliveryResult {
  deliveryId: string;
  webhookId: string;
  success: boolean;
  status: 'succeeded' | 'failed';
  responseCode?: number;
  error?: string;
}

/**
 * WebhookRetryService — runs in the worker to retry failed webhook deliveries.
 * The initial delivery is handled by the API WebhookService.
 * This service picks up deliveries that are in 'failed' state and have a nextRetryAt
 * in the past, with fewer than 5 total attempts.
 */
export class WebhookRetryService {
  static async retryFailedDeliveries(): Promise<WebhookDeliveryResult[]> {
    const now = new Date();

    const failedDeliveries = await prisma.webhookDelivery.findMany({
      where: {
        status: 'failed',
        nextRetryAt: { lte: now },
        attemptCount: { lt: 5 },
      },
      include: { webhook: true },
    });

    if (failedDeliveries.length === 0) return [];

    logger.info(`[WEBHOOK] Retrying ${failedDeliveries.length} failed deliveries`);

    const results: WebhookDeliveryResult[] = [];

    for (const delivery of failedDeliveries) {
      if (!delivery.webhook || !delivery.webhook.isActive) {
        // Skip inactive webhooks
        continue;
      }

      const result = await this.attemptDelivery(delivery.webhook, delivery);
      results.push(result);
    }

    return results;
  }

  private static async attemptDelivery(
    webhook: any,
    delivery: any
  ): Promise<WebhookDeliveryResult> {
    const payload = delivery.payload;
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'User-Agent': 'Kestrel-Hire-Webhook/1.0',
    };

    if (webhook.secret) {
      const signature = crypto
        .createHmac('sha256', webhook.secret)
        .update(JSON.stringify(payload))
        .digest('hex');
      headers['X-Kestrel-Signature'] = `sha256=${signature}`;
    }

    let responseCode: number | null = null;
    let success = false;
    let lastError: string | null = null;
    const newAttemptCount = delivery.attemptCount + 1;

    try {
      const response = await axios.post(webhook.url, payload, {
        headers,
        timeout: 10000,
      });

      responseCode = response.status;
      success = response.status >= 200 && response.status < 300;

      if (success) {
        await prisma.webhookDelivery.update({
          where: { id: delivery.id },
          data: {
            status: 'succeeded',
            responseCode,
            attemptCount: newAttemptCount,
            lastError: null,
            nextRetryAt: null,
            updatedAt: new Date(),
          },
        });

        logger.info(`[WEBHOOK] Delivery ${delivery.id} succeeded on retry attempt ${newAttemptCount}`);

        return {
          deliveryId: delivery.id,
          webhookId: delivery.webhookId,
          success: true,
          status: 'succeeded',
          responseCode,
        };
      } else {
        lastError = `HTTP ${responseCode}`;
      }
    } catch (error: any) {
      lastError = error instanceof Error ? error.message : 'Unknown error';
      responseCode = error.response?.status || null;
      logger.warn(`[WEBHOOK] Delivery ${delivery.id} retry attempt ${newAttemptCount} failed: ${lastError}`);
    }

    // Update with new attempt count and next retry time
    const retryDelayMs = 5000 * newAttemptCount; // exponential backoff
    const nextRetryAt = newAttemptCount < 5 ? new Date(Date.now() + retryDelayMs) : null;

    await prisma.webhookDelivery.update({
      where: { id: delivery.id },
      data: {
        status: newAttemptCount >= 5 ? 'failed' : 'failed', // stays failed
        responseCode,
        attemptCount: newAttemptCount,
        lastError,
        nextRetryAt,
        updatedAt: new Date(),
      },
    });

    return {
      deliveryId: delivery.id,
      webhookId: delivery.webhookId,
      success: false,
      status: 'failed',
      responseCode: responseCode || undefined,
      error: lastError || undefined,
    };
  }
}

export default WebhookRetryService;
