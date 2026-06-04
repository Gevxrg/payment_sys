import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import request from 'supertest';
import { createApp } from '../src/app';
import { Merchant } from '../src/models/Merchant';
import { Invoice } from '../src/models/Invoice';

let mongod: MongoMemoryServer;
const app = createApp();

const MERCHANT = {
  merchantId: 'test-merchant',
  feePercent: 2.5,
  webhookSecret: 'test-secret',
};

beforeAll(async () => {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
  await Merchant.create(MERCHANT);
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongod.stop();
});

afterEach(async () => {
  await Invoice.deleteMany({});
});

describe('POST /invoice', () => {
  it('creates an invoice and returns correct fee breakdown', async () => {
    const res = await request(app)
      .post('/invoice')
      .send({ amount: 10000, currency: 'USD', merchantId: MERCHANT.merchantId });

    expect(res.status).toBe(201);
    expect(res.body.invoiceId).toBeDefined();
    expect(res.body.amount).toBe(10000);
    expect(res.body.fee).toBe(250);         
    expect(res.body.amountToReceive).toBe(9750);
    expect(res.body.status).toBe('pending');
  });

  it('returns 400 for non-integer amount', async () => {
    const res = await request(app)
      .post('/invoice')
      .send({ amount: 99.5, currency: 'USD', merchantId: MERCHANT.merchantId });
    expect(res.status).toBe(400);
  });

  it('returns 400 for missing currency', async () => {
    const res = await request(app)
      .post('/invoice')
      .send({ amount: 1000, merchantId: MERCHANT.merchantId });
    expect(res.status).toBe(400);
  });

  it('returns 404 for unknown merchantId', async () => {
    const res = await request(app)
      .post('/invoice')
      .send({ amount: 1000, currency: 'USD', merchantId: 'no-such-merchant' });
    expect(res.status).toBe(404);
  });
});

describe('GET /invoice/:id', () => {
  it('returns pending invoice', async () => {
    const created = await request(app)
      .post('/invoice')
      .send({ amount: 5000, currency: 'EUR', merchantId: MERCHANT.merchantId });

    const res = await request(app).get(`/invoice/${created.body.invoiceId}`);
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('pending');
    expect(res.body.currency).toBe('EUR');
  });

  it('returns 404 for non-existent invoice', async () => {
    const res = await request(app).get('/invoice/non-existent-id');
    expect(res.status).toBe(404);
  });
});
