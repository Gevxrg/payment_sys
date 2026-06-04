import mongoose from 'mongoose';
import { createApp } from './app';
import { config } from './config';

async function main(): Promise<void> {
  await mongoose.connect(config.mongoUri);
  console.log('Connected to MongoDB');

  const app = createApp();
  app.listen(config.port, () => {
    console.log(`Server listening on port ${config.port}`);
  });
}

main().catch((err) => {
  console.error('Startup error:', err);
  process.exit(1);
});
