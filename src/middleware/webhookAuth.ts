import { RequestHandler } from 'express';
import crypto from 'crypto';
import { Merchant } from '../models/Merchant';
import { config } from '../config';

declare global {
  namespace Express {
    interface Request {
      webhookMerchantSecret?: string;
    }
  }
}

export const webhookAuth: RequestHandler = async (req, res, next) => {
  const signature = req.headers['x-signature'] as string | undefined;
  const timestampHeader = req.headers['x-timestamp'] as string | undefined;

  if (!signature || !timestampHeader) {
    res.status(401).json({ error: 'Missing X-Signature or X-Timestamp header' });
    return;
  }

  const timestamp = Number(timestampHeader);
  if (!Number.isFinite(timestamp)) {
    res.status(400).json({ error: 'Invalid X-Timestamp: must be a Unix timestamp in seconds' });
    return;
  }

  const nowSec = Math.floor(Date.now() / 1000);
  const ageSec = nowSec - timestamp;

  if (ageSec > config.webhookTimestampToleranceSec || ageSec < -60) {
    res.status(401).json({ error: 'X-Timestamp out of tolerance window' });
    return;
  }

  let payload: { invoiceId?: unknown; status?: unknown };
  try {
    payload = JSON.parse((req.body as Buffer).toString('utf8'));
  } catch {
    res.status(400).json({ error: 'Invalid JSON body' });
    return;
  }

  if (typeof payload.invoiceId !== 'string') {
    res.status(400).json({ error: 'Missing invoiceId in body' });
    return;
  }

  const { Invoice } = await import('../models/Invoice');
  const invoice = await Invoice.findOne({ invoiceId: payload.invoiceId });
  if (!invoice) {
    res.status(401).json({ error: 'Signature verification failed' });
    return;
  }

  const merchant = await Merchant.findOne({ merchantId: invoice.merchantId });
  if (!merchant) {
    res.status(401).json({ error: 'Signature verification failed' });
    return;
  }

  const expected = crypto
    .createHmac('sha256', merchant.webhookSecret)
    .update(req.body as Buffer)
    .digest('hex');

  if (!crypto.timingSafeEqual(Buffer.from(expected, 'hex'), Buffer.from(signature, 'hex'))) {
    res.status(401).json({ error: 'Signature verification failed' });
    return;
  }

  req.body = payload;
  next();
};
