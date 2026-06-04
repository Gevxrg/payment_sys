import { randomUUID } from 'crypto';
import { Invoice, IInvoice } from '../models/Invoice';
import { Merchant } from '../models/Merchant';

export interface CreateInvoiceInput {
  amount: number;
  currency: string;
  merchantId: string;
}

export interface CreateInvoiceResult {
  invoiceId: string;
  amount: number;
  fee: number;
  amountToReceive: number;
  currency: string;
  status: string;
}

/**
 * Calculates fee using integer arithmetic to avoid floating-point drift.
 *
 * amount and feePercent are both plain numbers; we multiply before dividing
 * so that the intermediate value stays integer-representable (amounts are
 * stored in minor units, e.g. cents, so 2.5% of 10000¢ = 250¢ exactly).
 */
export function calculateFee(amountMinorUnits: number, feePercent: number): number {
  return Math.round((amountMinorUnits * feePercent) / 100);
}

export async function createInvoice(input: CreateInvoiceInput): Promise<CreateInvoiceResult> {
  const merchant = await Merchant.findOne({ merchantId: input.merchantId });
  if (!merchant) {
    throw Object.assign(new Error('Merchant not found'), { statusCode: 404 });
  }

  const fee = calculateFee(input.amount, merchant.feePercent);
  const amountToReceive = input.amount - fee;

  const invoice = await Invoice.create({
    invoiceId: randomUUID(),
    merchantId: input.merchantId,
    currency: input.currency,
    amount: input.amount,
    fee,
    amountToReceive,
    status: 'pending',
  });

  return {
    invoiceId: invoice.invoiceId,
    amount: invoice.amount,
    fee: invoice.fee,
    amountToReceive: invoice.amountToReceive,
    currency: invoice.currency,
    status: invoice.status,
  };
}

export async function getInvoice(invoiceId: string): Promise<IInvoice> {
  const invoice = await Invoice.findOne({ invoiceId });
  if (!invoice) {
    throw Object.assign(new Error('Invoice not found'), { statusCode: 404 });
  }
  return invoice;
}
