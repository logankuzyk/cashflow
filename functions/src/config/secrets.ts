import { defineSecret } from 'firebase-functions/params';

export const geminiApiKey = defineSecret('GEMINI_API_KEY');
export const googleClientId = defineSecret('GOOGLE_CLIENT_ID');
export const googleClientSecret = defineSecret('GOOGLE_CLIENT_SECRET');
export const tokenEncryptionKey = defineSecret('TOKEN_ENCRYPTION_KEY');
