import 'dotenv/config';
import { z } from 'zod';

const environmentSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(8000),
  DATABASE_URL: z.string().url(),
  TOKEN_EXPIRATION_MINUTES: z.coerce.number().int().positive().default(1440),
  STORAGE_PATH: z.string().default('storage/app/private'),
  REPORT_IMAGE_STORAGE: z.enum(['local', 'vercel_blob']).default(
    process.env.VERCEL ? 'vercel_blob' : 'local',
  ),
  CORS_ORIGIN: z.string().default('*'),
});

export const env = environmentSchema.parse(process.env);
