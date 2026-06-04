import express from 'express';
import { invoiceRouter } from './routes/invoice';
import { webhookRouter } from './routes/webhook';

export function createApp(): express.Application {
  const app = express();

  app.use('/webhook', express.raw({ type: '*/*' }));
  app.use(express.json());

  app.use('/invoice', invoiceRouter);
  app.use('/webhook', webhookRouter);

  return app;
}
