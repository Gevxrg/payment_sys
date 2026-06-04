import Redis from 'ioredis';
import { Invoice } from '../models/Invoice';
import { config } from '../config';

let _redis: Redis | null = null;

export function getRedis(): Redis {
  if (!_redis) {
    _redis = new Redis(config.redisUrl);
  }
  return _redis;
}

/** For tests: inject a mock redis client */
export function setRedis(client: Redis): void {
  _redis = client;
}

export type WebhookStatus = 'paid' | 'failed';

export interface ProcessWebhookInput {
  invoiceId: string;
  status: WebhookStatus;
  nonce: string;
}

/**
 * Records the nonce in Redis with a TTL equal to the replay-protection window.
 * Returns false if the nonce was already seen (duplicate/replay).
 */
export async function claimNonce(nonce: string): Promise<boolean> {
  const redis = getRedis();
  const ttl = config.webhookTimestampToleranceSec * 2;
  // SET nonce 1 NX EX ttl — atomic: sets only if key doesn't exist
  const result = await redis.set(`nonce:${nonce}`, '1', 'EX', ttl, 'NX');
  return result === 'OK';
}

/**
 * Processes the webhook payload with idempotency and concurrency safety.
 *
 * Idempotency is achieved via an atomic findOneAndUpdate that transitions
 * status only from 'pending'. If the invoice is already paid/failed (e.g.
 * duplicate webhook delivery), the update is a no-op and we return gracefully.
 */
export async function processWebhook(input: ProcessWebhookInput): Promise<void> {
  const nonceAccepted = await claimNonce(input.nonce);
  if (!nonceAccepted) {
    throw Object.assign(new Error('Duplicate nonce: webhook already processed'), { statusCode: 409 });
  }

  const update =
    input.status === 'paid'
      ? { status: 'paid', creditedAt: new Date() }
      : { status: 'failed' };

  // Atomic: only transitions from 'pending' — prevents double-credit even
  // under concurrent requests, because MongoDB applies the write lock per doc.
  const invoice = await Invoice.findOneAndUpdate(
    { invoiceId: input.invoiceId, status: 'pending' },
    { $set: update },
    { returnDocument: 'after' },
  );

  if (!invoice) {
    // Either invoice doesn't exist, or it was already in a terminal state.
    // We check existence separately to give a meaningful error.
    const exists = await Invoice.exists({ invoiceId: input.invoiceId });
    if (!exists) {
      throw Object.assign(new Error('Invoice not found'), { statusCode: 404 });
    }
    // Already processed — idempotent, no error
  }
}
