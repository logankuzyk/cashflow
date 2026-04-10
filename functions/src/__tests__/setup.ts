import { afterAll, afterEach, beforeAll, expect } from 'vitest';

process.env.FIRESTORE_EMULATOR_HOST = 'localhost:8080';
process.env.FIREBASE_AUTH_EMULATOR_HOST = 'localhost:9099';
process.env.GCLOUD_PROJECT = 'cashflow-test';

process.env.CORS_ORIGIN = 'http://localhost:3000';
process.env.GEMINI_API_KEY = 'test-gemini-key';
process.env.TOKEN_ENCRYPTION_KEY = 'test-encryption-key-that-is-32-chars!!';
process.env.GOOGLE_CLIENT_ID = 'test-client-id';
process.env.GOOGLE_CLIENT_SECRET = 'test-client-secret';

beforeAll(() => {
  expect(process.env.FIRESTORE_EMULATOR_HOST).toBe('localhost:8080');
  expect(process.env.GCLOUD_PROJECT).toBe('cashflow-test');
});

afterEach(() => {
  expect(process.env.FIRESTORE_EMULATOR_HOST).toBeDefined();
});

afterAll(() => {
  expect(process.env.GCLOUD_PROJECT).toBe('cashflow-test');
});
