import { Schema, model, Document } from 'mongoose';

export type InvoiceStatus = 'pending' | 'paid' | 'failed';

export interface IInvoice extends Document {
  invoiceId: string;
  merchantId: string;
  currency: string;
  /** All monetary amounts are stored in minor units (e.g. cents) to avoid float errors */
  amount: number;
  fee: number;
  amountToReceive: number;
  status: InvoiceStatus;
  creditedAt?: Date;
}

const invoiceSchema = new Schema<IInvoice>(
  {
    invoiceId: { type: String, required: true, unique: true, index: true },
    merchantId: { type: String, required: true, index: true },
    currency: { type: String, required: true, uppercase: true, trim: true },
    amount: { type: Number, required: true },
    fee: { type: Number, required: true },
    amountToReceive: { type: Number, required: true },
    status: {
      type: String,
      enum: ['pending', 'paid', 'failed'],
      default: 'pending',
      required: true,
    },
    creditedAt: { type: Date },
  },
  { timestamps: true },
);

export const Invoice = model<IInvoice>('Invoice', invoiceSchema);
