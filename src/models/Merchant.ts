import { Schema, model, Document } from 'mongoose';

export interface IMerchant extends Document {
  merchantId: string;
  /** Fee percentage, e.g. 2.5 means 2.5% */
  feePercent: number;
  /** HMAC-SHA256 secret shared with the payment system */
  webhookSecret: string;
}

const merchantSchema = new Schema<IMerchant>(
  {
    merchantId: { type: String, required: true, unique: true, index: true },
    feePercent: { type: Number, required: true, min: 0, max: 100 },
    webhookSecret: { type: String, required: true },
  },
  { timestamps: true },
);

export const Merchant = model<IMerchant>('Merchant', merchantSchema);
