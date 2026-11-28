import dotenv from 'dotenv';
import path from 'path';
import { z } from 'zod';

dotenv.config({ path: path.resolve(process.cwd(), '.env') });
dotenv.config({ path: path.resolve(process.cwd(), '../../.env') });

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(5000),
  CLIENT_URL: z.string().default('http://localhost:5173'),
  SERVER_URL: z.string().default('http://localhost:5000'),
  DATABASE_URL: z
    .string()
    .default('postgresql://canteen_user:canteen_password@localhost:5432/smart_canteen?schema=public'),
  JWT_SECRET: z.string().min(16).default('dev-only-jwt-secret-key-change-in-production'),
  JWT_REFRESH_SECRET: z
    .string()
    .min(16)
    .default('dev-only-refresh-secret-key-change-in-production'),
  JWT_EXPIRES_IN: z.string().default('15m'),
  JWT_REFRESH_EXPIRES_IN: z.string().default('7d'),
  QR_SIGNING_SECRET: z
    .string()
    .min(16)
    .default('dev-only-qr-hmac-secret-key-change-in-production'),
  PAYMENT_PROVIDER: z.enum(['mock', 'razorpay']).default('mock'),
  PAYMENT_KEY: z.string().optional(),
  PAYMENT_SECRET: z.string().optional(),
  AI_SERVICE_URL: z.string().optional(),
});

const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
  console.error('Invalid environment variables:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = parsed.data;
