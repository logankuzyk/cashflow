import { z } from 'zod';

export const appConfig = z.object({
  googleClientId: z.string().min(1),
  corsOrigin: z.string().url().min(1),
  geminiApiKey: z.string().min(1),
  googleClientSecret: z.string().min(1),
  tokenEncryptionKey: z.string().min(32),
});

export type AppConfig = z.infer<typeof appConfig>;

export function parseConfig(): AppConfig {
  return appConfig.parse({
    googleClientId: process.env.GOOGLE_CLIENT_ID,
    corsOrigin: process.env.CORS_ORIGIN,
    geminiApiKey: process.env.GEMINI_API_KEY,
    googleClientSecret: process.env.GOOGLE_CLIENT_SECRET,
    tokenEncryptionKey: process.env.TOKEN_ENCRYPTION_KEY,
  });
}
