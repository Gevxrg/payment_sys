import { Router, Request, Response } from 'express';
import { processWebhook, WebhookStatus } from '../services/webhookService';
import { webhookAuth } from '../middleware/webhookAuth';

export const webhookRouter = Router();

webhookRouter.post(
  '/',
  // express.raw is applied in app.ts for this route before JSON parsing
  webhookAuth,
  async (req: Request, res: Response): Promise<void> => {
    const { invoiceId, status, nonce } = req.body as Record<string, unknown>;

    if (typeof invoiceId !== 'string' || invoiceId.trim().length === 0) {
      res.status(400).json({ error: 'invoiceId is required' });
      return;
    }
    if (status !== 'paid' && status !== 'failed') {
      res.status(400).json({ error: 'status must be "paid" or "failed"' });
      return;
    }
    if (typeof nonce !== 'string' || nonce.trim().length === 0) {
      res.status(400).json({ error: 'nonce is required in body' });
      return;
    }

    try {
      await processWebhook({ invoiceId, status: status as WebhookStatus, nonce });
      res.json({ ok: true });
    } catch (err: unknown) {
      const e = err as { message?: string; statusCode?: number };
      res.status(e.statusCode ?? 500).json({ error: e.message ?? 'Internal server error' });
    }
  },
);
