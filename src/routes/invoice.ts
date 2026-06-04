import { Router, Request, Response } from 'express';
import { createInvoice, getInvoice } from '../services/invoiceService';

export const invoiceRouter = Router();

invoiceRouter.post('/', async (req: Request, res: Response): Promise<void> => {
  const { amount, currency, merchantId } = req.body as Record<string, unknown>;

  if (typeof amount !== 'number' || !Number.isInteger(amount) || amount <= 0) {
    res.status(400).json({ error: 'amount must be a positive integer (minor units, e.g. cents)' });
    return;
  }
  if (typeof currency !== 'string' || currency.trim().length === 0) {
    res.status(400).json({ error: 'currency is required' });
    return;
  }
  if (typeof merchantId !== 'string' || merchantId.trim().length === 0) {
    res.status(400).json({ error: 'merchantId is required' });
    return;
  }

  try {
    const result = await createInvoice({ amount, currency, merchantId });
    res.status(201).json(result);
  } catch (err: unknown) {
    const e = err as { message?: string; statusCode?: number };
    res.status(e.statusCode ?? 500).json({ error: e.message ?? 'Internal server error' });
  }
});

invoiceRouter.get('/:id', async (req: Request, res: Response): Promise<void> => {
  try {
    const invoice = await getInvoice(req.params['id'] as string);
    res.json({
      invoiceId: invoice.invoiceId,
      merchantId: invoice.merchantId,
      currency: invoice.currency,
      amount: invoice.amount,
      fee: invoice.fee,
      amountToReceive: invoice.amountToReceive,
      status: invoice.status,
      creditedAt: invoice.creditedAt,
      createdAt: (invoice as unknown as { createdAt: Date }).createdAt,
    });
  } catch (err: unknown) {
    const e = err as { message?: string; statusCode?: number };
    res.status(e.statusCode ?? 500).json({ error: e.message ?? 'Internal server error' });
  }
});
