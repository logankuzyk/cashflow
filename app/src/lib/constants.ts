export const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || 'http://localhost:5001';

export const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID || '';

export const PAGINATION_DEFAULT_LIMIT = 50;
export const PAGINATION_MAX_LIMIT = 200;
export const POLL_INTERVAL_MS = 3000;
