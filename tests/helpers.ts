import crypto from 'crypto';

export function makeSignature(body: string | Buffer, secret: string): string {
  const buf = typeof body === 'string' ? Buffer.from(body, 'utf8') : body;
  return crypto.createHmac('sha256', secret).update(buf).digest('hex');
}

export function nowSec(): number {
  return Math.floor(Date.now() / 1000);
}

export function makeWebhookHeaders(
  body: string,
  secret: string,
  opts: { tsOffset?: number; nonce?: string } = {},
): Record<string, string> {
  const timestamp = String(nowSec() + (opts.tsOffset ?? 0));
  const nonce = opts.nonce ?? crypto.randomUUID();
  const bodyWithNonce = JSON.parse(body) as Record<string, unknown>;
  bodyWithNonce.nonce = nonce;
  const finalBody = JSON.stringify(bodyWithNonce);
  return {
    'content-type': 'application/json',
    'x-signature': makeSignature(finalBody, secret),
    'x-timestamp': timestamp,
    _nonce: nonce,
    _body: finalBody,
  };
}
