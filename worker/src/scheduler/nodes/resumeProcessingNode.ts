import { Queue } from 'bullmq';
import { Redis } from 'ioredis';
import { S3Client } from '@aws-sdk/client-s3';

const redisConnection = new Redis(process.env.REDIS_URL || 'redis://localhost:6379/0');
const s3Client = new S3Client({
  endpoint: process.env.S3_ENDPOINT,
  credentials: {
    accessKeyId: process.env.S3_ACCESS_KEY || 'minioadmin',
    secretAccessKey: process.env.S3_SECRET_KEY || 'minioadmin',
  },
  region: process.env.S3_REGION,
});

export const resumeProcessingQueue = new Queue(
  'resumeProcessing',
  {
    connection: redisConnection,
  }
);

export const s3ClientSingleton = s3Client;
export const redisConnectionSingleton = redisConnection;
