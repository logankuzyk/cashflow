import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../../config/firebase.js', () => ({
  db: {
    collection: vi.fn().mockReturnValue({
      doc: vi.fn().mockReturnValue({
        get: vi.fn().mockResolvedValue({ data: () => undefined, exists: false }),
        set: vi.fn().mockResolvedValue(undefined),
      }),
    }),
  },
}));

vi.mock('googleapis', () => ({
  google: {
    auth: {
      OAuth2: vi.fn().mockImplementation(() => ({
        getAccessToken: vi.fn().mockResolvedValue({ token: 'access-token' }),
        getToken: vi.fn().mockResolvedValue({ tokens: { refresh_token: 'rt', scope: 'a b' } }),
        getTokenInfo: vi.fn().mockResolvedValue({ expiry_date: Date.now(), scopes: ['a', 'b'] }),
        setCredentials: vi.fn(),
      })),
    },
  },
}));

vi.mock('firebase-functions/logger', () => ({
  error: vi.fn(),
  info: vi.fn(),
  warn: vi.fn(),
}));

import { decryptToken, encryptToken } from '../../../services/oauth.service.js';

describe('oauth.service', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.GOOGLE_CLIENT_ID = 'test-client-id';
    process.env.GOOGLE_CLIENT_SECRET = 'test-client-secret';
    process.env.GOOGLE_OAUTH_REDIRECT_URI = 'http://localhost/callback';
    process.env.TOKEN_ENCRYPTION_KEY = 'dGVzdC1lbmNyeXB0aW9uLWtleS0xMjM0NTY3ODk=';
  });

  describe('encryption roundtrip', () => {
    it('encryptToken then decryptToken returns original value', () => {
      const original = 'my-super-secret-refresh-token-1234567890';

      const encrypted = encryptToken(original);
      const decrypted = decryptToken(encrypted);

      expect(decrypted).toBe(original);
    });

    it('works with empty string', () => {
      const original = '';

      const encrypted = encryptToken(original);
      const decrypted = decryptToken(encrypted);

      expect(decrypted).toBe(original);
    });

    it('works with unicode content', () => {
      const original = 'token-with-émojis-🔑-and-ünïcödé';

      const encrypted = encryptToken(original);
      const decrypted = decryptToken(encrypted);

      expect(decrypted).toBe(original);
    });

    it('works with very long tokens', () => {
      const original = 'x'.repeat(4096);

      const encrypted = encryptToken(original);
      const decrypted = decryptToken(encrypted);

      expect(decrypted).toBe(original);
    });
  });

  describe('different inputs produce different ciphertexts', () => {
    it('same plaintext encrypts to different ciphertexts (random IV)', () => {
      const token = 'same-token';

      const encrypted1 = encryptToken(token);
      const encrypted2 = encryptToken(token);

      expect(encrypted1).not.toBe(encrypted2);
    });

    it('different plaintexts produce different ciphertexts', () => {
      const encrypted1 = encryptToken('token-alpha');
      const encrypted2 = encryptToken('token-beta');

      expect(encrypted1).not.toBe(encrypted2);
    });
  });

  describe('tampered ciphertext fails to decrypt', () => {
    it('throws when ciphertext bytes are modified', () => {
      const encrypted = encryptToken('legit-token');

      const buf = Buffer.from(encrypted, 'base64url');
      buf[buf.length - 1] ^= 0xff;
      const tampered = buf.toString('base64url');

      expect(() => decryptToken(tampered)).toThrow();
    });

    it('throws on truncated ciphertext', () => {
      const encrypted = encryptToken('legit-token');
      const truncated = encrypted.slice(0, 10);

      expect(() => decryptToken(truncated)).toThrow();
    });

    it('throws on completely invalid input', () => {
      expect(() => decryptToken('not-valid-base64url-!!!')).toThrow();
    });
  });
});
