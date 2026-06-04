import mongoose from 'mongoose';
import { Merchant } from '../src/models/Merchant';
import { config } from '../src/config';

const MERCHANTS = [
  {
    merchantId: 'merchant_001',
    feePercent: 2.5,
    webhookSecret: 'super-secret-key-001',
  },
  {
    merchantId: 'merchant_002',
    feePercent: 1.0,
    webhookSecret: 'super-secret-key-002',
  },
];

async function seed(): Promise<void> {
  await mongoose.connect(config.mongoUri);
  for (const m of MERCHANTS) {
    await Merchant.updateOne({ merchantId: m.merchantId }, m, { upsert: true });
    console.log(`Upserted merchant: ${m.merchantId}`);
  }
  console.log('Seed complete');
  await mongoose.disconnect();
}

seed().catch((err) => {
  console.error(err);
  process.exit(1);
});
