export const config = {
  mongoUri: process.env.MONGO_URI ?? 'mongodb://localhost:27017/payment_sys',
  redisUrl: process.env.REDIS_URL ?? 'redis://localhost:6379',
  port: Number(process.env.PORT ?? 3000),

  webhookTimestampToleranceSec: Number(process.env.WEBHOOK_TIMESTAMP_TOLERANCE ?? 300),
} as const;
