import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import crypto from 'crypto';
import request from 'supertest';
import Redis from 'ioredis';
import { createApp } from '../src/app';
import { Merchant } from '../src/models/Merchant';
import { Invoice } from '../src/models/Invoice';
import { setRedis } from '../src/services/webhookService';

let mongod: MongoMemoryServer;
const app = createApp();

const SECRET = 'test-webhook-secret';
const MERCHANT = {
  merchantId: 'webhook-test-merchant',
  feePercent: 1,
  webhookSecret: SECRET,
};

function nowSec(): number {
  return Math.floor(Date.now() / 1000);
}

function buildBody(invoiceId: string, status: string, nonce: string): string {
  return JSON.stringify({ invoiceId, status, nonce });
}

function signBody(body: string, secret = SECRET): string {
  return crypto.createHmac('sha256', secret).update(Buffer.from(body, 'utf8')).digest('hex');
}

async function createTestInvoice(): Promise<string> {
  const inv = await Invoice.create({
    invoiceId: crypto.randomUUID(),
    merchantId: MERCHANT.merchantId,
    currency: 'USD',
    amount: 10000,
    fee: 100,
    amountToReceive: 9900,
    status: 'pending',
  });
  return inv.invoiceId;
}

beforeAll(async () => {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
  await Merchant.create(MERCHANT);

  setRedis(new Redis());
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongod.stop();
});

afterEach(async () => {
  await Invoice.deleteMany({});
});

// ─── 1. Signature verification ───────────────────────────────────────────────

describe('POST /webhook – signature verification', () => {
  it('accepts a correctly signed request', async () => {
    const invoiceId = await createTestInvoice();
    const nonce = crypto.randomUUID();
    const body = buildBody(invoiceId, 'paid', nonce);

    const res = await request(app)
      .post('/webhook')
      .set('content-type', 'application/json')
      .set('x-signature', signBody(body))
      .set('x-timestamp', String(nowSec()))
      .send(body);

    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
  });

  it('rejects a tampered body (wrong signature)', async () => {
    const invoiceId = await createTestInvoice();
    const nonce = crypto.randomUUID();
    const body = buildBody(invoiceId, 'paid', nonce);

    const res = await request(app)
      .post('/webhook')
      .set('content-type', 'application/json')
      .set('x-signature', signBody(body + 'tampered'))
      .set('x-timestamp', String(nowSec()))
      .send(body);

    expect(res.status).toBe(401);
  });

  it('rejects a request signed with the wrong secret', async () => {
    const invoiceId = await createTestInvoice();
    const nonce = crypto.randomUUID();
    const body = buildBody(invoiceId, 'paid', nonce);

    const res = await request(app)
      .post('/webhook')
      .set('content-type', 'application/json')
      .set('x-signature', signBody(body, 'wrong-secret'))
      .set('x-timestamp', String(nowSec()))
      .send(body);

    expect(res.status).toBe(401);
  });

  it('rejects a request with a stale timestamp (> 5 min old)', async () => {
    const invoiceId = await createTestInvoice();
    const nonce = crypto.randomUUID();
    const body = buildBody(invoiceId, 'paid', nonce);
    const staleTs = String(nowSec() - 400);

    const res = await request(app)
      .post('/webhook')
      .set('content-type', 'application/json')
      .set('x-signature', signBody(body))
      .set('x-timestamp', staleTs)
      .send(body);

    expect(res.status).toBe(401);
  });

  it('rejects a request with no signature header', async () => {
    const invoiceId = await createTestInvoice();
    const body = buildBody(invoiceId, 'paid', crypto.randomUUID());

    const res = await request(app)
      .post('/webhook')
      .set('content-type', 'application/json')
      .set('x-timestamp', String(nowSec()))
      .send(body);

    expect(res.status).toBe(401);
  });
});

// ─── 2. Idempotency (duplicate webhook delivery) ──────────────────────────────

describe('POST /webhook – idempotency', () => {
  it('processes paid status exactly once on duplicate delivery (same nonce)', async () => {
    const invoiceId = await createTestInvoice();
    const nonce = crypto.randomUUID();
    const body = buildBody(invoiceId, 'paid', nonce);
    const headers = {
      'content-type': 'application/json',
      'x-signature': signBody(body),
      'x-timestamp': String(nowSec()),
    };

    const first = await request(app).post('/webhook').set(headers).send(body);
    expect(first.status).toBe(200);

    const second = await request(app).post('/webhook').set(headers).send(body);
    expect(second.status).toBe(409);

    const inv = await Invoice.findOne({ invoiceId });
    expect(inv?.status).toBe('paid');
    expect(inv?.creditedAt).toBeDefined();
  });

  it('processes paid status exactly once even with a fresh nonce (invoice already terminal)', async () => {
    const invoiceId = await createTestInvoice();

    const sendPaid = async (nonce: string): Promise<number> => {
      const body = buildBody(invoiceId, 'paid', nonce);
      const res = await request(app)
        .post('/webhook')
        .set('content-type', 'application/json')
        .set('x-signature', signBody(body))
        .set('x-timestamp', String(nowSec()))
        .send(body);
      return res.status;
    };

    const first = await sendPaid(crypto.randomUUID());
    expect(first).toBe(200);

    const second = await sendPaid(crypto.randomUUID());
    expect(second).toBe(200);

    const inv = await Invoice.findOne({ invoiceId });
    expect(inv?.status).toBe('paid');
  });

  it('updates status to failed correctly', async () => {
    const invoiceId = await createTestInvoice();
    const body = buildBody(invoiceId, 'failed', crypto.randomUUID());

    const res = await request(app)
      .post('/webhook')
      .set('content-type', 'application/json')
      .set('x-signature', signBody(body))
      .set('x-timestamp', String(nowSec()))
      .send(body);

    expect(res.status).toBe(200);
    const inv = await Invoice.findOne({ invoiceId });
    expect(inv?.status).toBe('failed');
    expect(inv?.creditedAt).toBeUndefined();
  });
});
