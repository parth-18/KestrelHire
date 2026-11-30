import { Request, Response } from 'express';
import { WebhookService } from '../services/webhookService';
import logger from '../../../utils/logger';

function isValidWebhookUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export class WebhookController {
  static async getWebhooks(req: Request, res: Response) {
    try {
      const { organisationId } = req as any;

      const webhooks = await WebhookService.getWebhooks(organisationId);

      res.status(200).json(webhooks);
    } catch (error) {
      logger.error('Get webhooks error:', error);
      res.status(500).json({ error: 'Failed to fetch webhooks' });
    }
  }

  static async createWebhook(req: Request, res: Response) {
    try {
      const { organisationId } = req as any;
      const { url, events, secret, isActive } = req.body;

      if (!url || typeof url !== 'string' || !isValidWebhookUrl(url)) {
        return res.status(400).json({ error: 'A valid http(s) URL is required' });
      }

      if (!events || !Array.isArray(events) || events.length === 0) {
        return res.status(400).json({ error: 'At least one event must be selected' });
      }

      if (url !== undefined && (typeof url !== 'string' || !isValidWebhookUrl(url))) {
        return res.status(400).json({ error: 'A valid http(s) URL is required' });
      }

      const validEvents = ['application.stage_changed', 'application.hired'];
      const invalidEvents = events.filter((e: string) => !validEvents.includes(e));
      if (invalidEvents.length > 0) {
        return res.status(400).json({ error: `Invalid events: ${invalidEvents.join(', ')}` });
      }

      const webhook = await WebhookService.registerWebhook(
        organisationId,
        url,
        events,
        secret,
        isActive !== undefined ? isActive : true
      );

      res.status(201).json({
        message: 'Webhook registered successfully',
        webhook,
      });
    } catch (error) {
      logger.error('Create webhook error:', error);
      res.status(500).json({ error: 'Failed to register webhook' });
    }
  }

  static async updateWebhook(req: Request, res: Response) {
    try {
      const { webhookId } = req.params;
      const { organisationId } = req as any;
      const { url, events, isActive, secret } = req.body;

      if (url !== undefined && (typeof url !== 'string' || !isValidWebhookUrl(url))) {
        return res.status(400).json({ error: 'A valid http(s) URL is required' });
      }

      const validEvents = ['application.stage_changed', 'application.hired'];
      if (events && (!Array.isArray(events) || events.length === 0)) {
        return res.status(400).json({ error: 'At least one event must be selected' });
      }
      if (events) {
        const invalidEvents = events.filter((e: string) => !validEvents.includes(e));
        if (invalidEvents.length > 0) {
          return res.status(400).json({ error: `Invalid events: ${invalidEvents.join(', ')}` });
        }
      }

      const webhook = await WebhookService.updateWebhook(webhookId, organisationId, {
        ...(url !== undefined && { url }),
        ...(events !== undefined && { events }),
        ...(isActive !== undefined && { isActive }),
        ...(secret !== undefined && { secret }),
      });

      res.status(200).json({
        message: 'Webhook updated successfully',
        webhook,
      });
    } catch (error) {
      logger.error('Update webhook error:', error);
      res.status(404).json({ error: error instanceof Error ? error.message : 'Webhook not found' });
    }
  }

  static async deleteWebhook(req: Request, res: Response) {
    try {
      const { webhookId } = req.params;
      const { organisationId } = req as any;

      await WebhookService.deleteWebhook(webhookId, organisationId);

      res.status(200).json({ message: 'Webhook deleted successfully' });
    } catch (error) {
      logger.error('Delete webhook error:', error);
      res.status(404).json({ error: error instanceof Error ? error.message : 'Webhook not found' });
    }
  }

  static async getWebhookDeliveries(req: Request, res: Response) {
    try {
      const { webhookId } = req.params;
      const { organisationId } = req as any;
      const { page = 1, limit = 50 } = req.query;

      const result = await WebhookService.getWebhookDeliveries(
        webhookId,
        organisationId,
        parseInt(page as string),
        parseInt(limit as string)
      );

      res.status(200).json(result);
    } catch (error) {
      logger.error('Get webhook deliveries error:', error);
      if (error instanceof Error && error.message === 'Webhook not found') {
        return res.status(404).json({ error: 'Webhook not found' });
      }
      res.status(500).json({ error: 'Failed to fetch webhook deliveries' });
    }
  }

  static async retryFailedDeliveries(req: Request, res: Response) {
    try {
      const { organisationId } = req as any;
      const results = await WebhookService.retryFailedDeliveries(organisationId);

      res.status(200).json({
        message: `Retry completed: ${results.length} deliveries retried`,
        results,
      });
    } catch (error) {
      logger.error('Retry webhook deliveries error:', error);
      res.status(500).json({ error: 'Failed to retry webhook deliveries' });
    }
  }
}

export default WebhookController;
