import * as crypto from 'node:crypto';

import * as logger from 'firebase-functions/logger';
import { google } from 'googleapis';

import { AppError } from '@src/api/errors.js';
import { db } from '@src/config/firebase.js';

const AES_ALGORITHM = 'aes-256-gcm';
const AUTH_TAG_BYTES = 16;
const IV_BYTES = 12;
const USERS_COLLECTION = 'users';

type GoogleOAuth2Client = InstanceType<typeof google.auth.OAuth2>;

type GetOAuth2ClientParams = {
  userId: string;
};

type GetOAuthStatusParams = {
  userId: string;
};

type StoreRefreshTokenParams = {
  authorizationCode: string;
  userId: string;
};

function createOAuth2Client(): GoogleOAuth2Client {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  if (
    typeof clientId !== 'string' ||
    clientId.length === 0 ||
    typeof clientSecret !== 'string' ||
    clientSecret.length === 0
  ) {
    throw AppError.internal('Google OAuth client credentials are not configured');
  }
  return new google.auth.OAuth2(clientId, clientSecret);
}

function getRedirectUriForTokenExchange(): string {
  const redirectUri = process.env.GOOGLE_OAUTH_REDIRECT_URI;
  if (typeof redirectUri !== 'string' || redirectUri.length === 0) {
    throw AppError.internal('GOOGLE_OAUTH_REDIRECT_URI is not configured');
  }
  return redirectUri;
}

function getTokenEncryptionKey(): Buffer {
  const raw = process.env.TOKEN_ENCRYPTION_KEY;
  if (typeof raw !== 'string' || raw.length === 0) {
    throw AppError.internal('TOKEN_ENCRYPTION_KEY is not configured');
  }
  const decoded = Buffer.from(raw, 'base64');
  if (decoded.length === 32) {
    return decoded;
  }
  return crypto.createHash('sha256').update(raw, 'utf8').digest();
}

export function encryptToken(token: string): string {
  const key = getTokenEncryptionKey();
  const iv = crypto.randomBytes(IV_BYTES);
  const cipher = crypto.createCipheriv(AES_ALGORITHM, key, iv);
  const ciphertext = Buffer.concat([cipher.update(token, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return Buffer.concat([iv, authTag, ciphertext]).toString('base64url');
}

export function decryptToken(encrypted: string): string {
  const key = getTokenEncryptionKey();
  const payload = Buffer.from(encrypted, 'base64url');
  const iv = payload.subarray(0, IV_BYTES);
  const authTag = payload.subarray(IV_BYTES, IV_BYTES + AUTH_TAG_BYTES);
  const ciphertext = payload.subarray(IV_BYTES + AUTH_TAG_BYTES);
  if (iv.length !== IV_BYTES || authTag.length !== AUTH_TAG_BYTES) {
    throw AppError.unauthorized('Stored OAuth token is corrupted');
  }
  const decipher = crypto.createDecipheriv(AES_ALGORITHM, key, iv);
  decipher.setAuthTag(authTag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8');
}

function mapGoogleOAuthError(error: unknown): AppError {
  if (error instanceof AppError) {
    return error;
  }
  const message = error instanceof Error ? error.message : String(error);
  if (message.includes('invalid_grant')) {
    return AppError.badRequest('OAuth authorization code is invalid or has expired');
  }
  return AppError.internal('Google OAuth request failed');
}

function parseScopeList(scope: string | null | undefined): string[] {
  if (scope === undefined || scope === null || scope.length === 0) {
    return [];
  }
  return scope.split(' ').filter(Boolean);
}

export async function storeRefreshToken({
  authorizationCode,
  userId,
}: StoreRefreshTokenParams): Promise<{ oauthStatus: 'connected'; scopes: string[] }> {
  const oauth2Client = createOAuth2Client();
  const redirectUri = getRedirectUriForTokenExchange();

  try {
    const { tokens } = await oauth2Client.getToken({
      code: authorizationCode,
      redirect_uri: redirectUri,
    });

    if (typeof tokens.refresh_token !== 'string' || tokens.refresh_token.length === 0) {
      throw AppError.badRequest('Google did not return a refresh token; revoke app access and reconnect');
    }

    const scopes = parseScopeList(tokens.scope);
    const encryptedRefreshToken = encryptToken(tokens.refresh_token);

    await db
      .collection(USERS_COLLECTION)
      .doc(userId)
      .set(
        {
          encryptedRefreshToken,
          hasRefreshToken: true,
          oauthScopes: scopes,
        },
        { merge: true },
      );

    return { oauthStatus: 'connected', scopes };
  } catch (error: unknown) {
    if (error instanceof AppError) {
      throw error;
    }
    logger.error('storeRefreshToken: token exchange failed', { error, userId });
    throw mapGoogleOAuthError(error);
  }
}

export async function getOAuthStatus({
  userId,
}: GetOAuthStatusParams): Promise<{
  isConnected: boolean;
  scopes: string[];
  tokenExpiresAt: string | null;
}> {
  const snapshot = await db.collection(USERS_COLLECTION).doc(userId).get();
  if (!snapshot.exists) {
    return { isConnected: false, scopes: [], tokenExpiresAt: null };
  }

  const data = snapshot.data() as { encryptedRefreshToken?: string } | undefined;
  const encrypted = data?.encryptedRefreshToken;
  if (typeof encrypted !== 'string' || encrypted.length === 0) {
    return { isConnected: false, scopes: [], tokenExpiresAt: null };
  }

  let refreshToken: string;
  try {
    refreshToken = decryptToken(encrypted);
  } catch (error: unknown) {
    logger.warn('getOAuthStatus: failed to decrypt stored token', { error, userId });
    return { isConnected: false, scopes: [], tokenExpiresAt: null };
  }

  const oauth2Client = createOAuth2Client();
  oauth2Client.setCredentials({ refresh_token: refreshToken });

  try {
    const { token: accessToken } = await oauth2Client.getAccessToken();
    if (accessToken === undefined || accessToken === null || accessToken === '') {
      logger.warn('getOAuthStatus: no access token after refresh', { userId });
      return { isConnected: false, scopes: [], tokenExpiresAt: null };
    }

    const tokenInfo = await oauth2Client.getTokenInfo(accessToken);
    const scopes = tokenInfo.scopes ?? [];
    const tokenExpiresAt =
      typeof tokenInfo.expiry_date === 'number'
        ? new Date(tokenInfo.expiry_date).toISOString()
        : null;

    return { isConnected: true, scopes, tokenExpiresAt };
  } catch (error: unknown) {
    logger.warn('getOAuthStatus: token info check failed', { error, userId });
    return { isConnected: false, scopes: [], tokenExpiresAt: null };
  }
}

export async function getOAuth2Client({ userId }: GetOAuth2ClientParams): Promise<GoogleOAuth2Client> {
  const snapshot = await db.collection(USERS_COLLECTION).doc(userId).get();
  if (!snapshot.exists) {
    throw AppError.unauthorized('Google Drive is not connected for this user');
  }

  const data = snapshot.data() as { encryptedRefreshToken?: string } | undefined;
  const encrypted = data?.encryptedRefreshToken;
  if (typeof encrypted !== 'string' || encrypted.length === 0) {
    throw AppError.unauthorized('Google Drive is not connected for this user');
  }

  let refreshToken: string;
  try {
    refreshToken = decryptToken(encrypted);
  } catch (error: unknown) {
    if (error instanceof AppError) {
      throw error;
    }
    logger.warn('getOAuth2Client: failed to decrypt stored token', { error, userId });
    throw AppError.unauthorized('Stored OAuth token is invalid');
  }

  const oauth2Client = createOAuth2Client();
  oauth2Client.setCredentials({ refresh_token: refreshToken });
  return oauth2Client;
}
