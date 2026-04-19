function resolveApiBaseUrl(): string {
  const configured = import.meta.env.VITE_API_BASE_URL;
  if (typeof configured === 'string' && configured.length > 0) {
    return configured;
  }

  if (import.meta.env.PROD) {
    throw new Error(
      'VITE_API_BASE_URL is missing. Add app/.env.production (see .env.production.example) before npm run build.',
    );
  }

  const projectId = import.meta.env.VITE_FIREBASE_PROJECT_ID;
  if (typeof projectId === 'string' && projectId.length > 0) {
    return `http://localhost:5001/${projectId}/us-central1/api`;
  }

  throw new Error(
    'Set VITE_API_BASE_URL in app/.env.development.local or set VITE_FIREBASE_PROJECT_ID (see .env.development.local.example).',
  );
}

export const API_BASE_URL = resolveApiBaseUrl();

export const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID || '';

export const PAGINATION_DEFAULT_LIMIT = 50;
export const PAGINATION_MAX_LIMIT = 200;
export const POLL_INTERVAL_MS = 3000;
