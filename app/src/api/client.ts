import { API_BASE_URL } from '@/lib/constants';
import { auth } from '@/lib/firebase';

export type ApiErrorResponse = {
  code: string;
  message: string;
  details?: unknown;
};

export class ApiError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly status: number,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = 'ApiError';
  }

  get isValidationError() {
    return this.code === 'VALIDATION_ERROR';
  }
  get isNotFound() {
    return this.code === 'NOT_FOUND';
  }
  get isConflict() {
    return this.code === 'CONFLICT';
  }
  get isUnauthorized() {
    return this.code === 'UNAUTHORIZED';
  }
  get isOAuthError() {
    return this.code === 'OAUTH_ERROR';
  }
  get isDriveError() {
    return this.code === 'DRIVE_ERROR';
  }
  get isGeminiError() {
    return this.code === 'GEMINI_ERROR';
  }
}

async function getAuthToken(forceRefresh = false): Promise<string> {
  const user = auth.currentUser;
  if (!user) throw new ApiError('UNAUTHORIZED', 'Not authenticated', 401);
  return user.getIdToken(forceRefresh);
}

async function request<T>(
  path: string,
  options: RequestInit = {},
  retry = true,
): Promise<T> {
  const token = await getAuthToken();

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      ...options.headers,
    },
  });

  if (response.status === 401 && retry) {
    const freshToken = await getAuthToken(true);
    const retryResponse = await fetch(`${API_BASE_URL}${path}`, {
      ...options,
      headers: {
        Authorization: `Bearer ${freshToken}`,
        'Content-Type': 'application/json',
        ...options.headers,
      },
    });

    if (!retryResponse.ok) {
      const body = await retryResponse.json().catch(() => null);
      const err = body?.error;
      throw new ApiError(
        err?.code || 'UNKNOWN',
        err?.message || retryResponse.statusText,
        retryResponse.status,
        err?.details,
      );
    }
    if (retryResponse.status === 204) {
      return undefined as T;
    }
    const body = await retryResponse.json();
    return body.data as T;
  }

  if (!response.ok) {
    const body = await response.json().catch(() => null);
    const err = body?.error;
    throw new ApiError(
      err?.code || 'UNKNOWN',
      err?.message || response.statusText,
      response.status,
      err?.details,
    );
  }

  if (response.status === 204) {
    return undefined as T;
  }

  const body = await response.json();
  return body as T;
}

export const api = {
  get<T>(path: string, params?: Record<string, string | number | boolean | undefined>): Promise<T> {
    const searchParams = new URLSearchParams();
    if (params) {
      for (const [key, value] of Object.entries(params)) {
        if (value !== undefined && value !== '') {
          searchParams.set(key, String(value));
        }
      }
    }
    const query = searchParams.toString();
    return request<T>(`${path}${query ? `?${query}` : ''}`);
  },

  post<T>(
    path: string,
    body?: unknown,
    params?: Record<string, string | number | boolean | undefined>,
  ): Promise<T> {
    const searchParams = new URLSearchParams();
    if (params) {
      for (const [key, value] of Object.entries(params)) {
        if (value !== undefined && value !== '') {
          searchParams.set(key, String(value));
        }
      }
    }
    const query = searchParams.toString();
    return request<T>(`${path}${query ? `?${query}` : ''}`, {
      body: body ? JSON.stringify(body) : undefined,
      method: 'POST',
    });
  },

  patch<T>(path: string, body?: unknown): Promise<T> {
    return request<T>(path, {
      body: body ? JSON.stringify(body) : undefined,
      method: 'PATCH',
    });
  },

  delete<T>(
    path: string,
    params?: Record<string, string | number | boolean | undefined>,
  ): Promise<T> {
    const searchParams = new URLSearchParams();
    if (params) {
      for (const [key, value] of Object.entries(params)) {
        if (value !== undefined && value !== '') {
          searchParams.set(key, String(value));
        }
      }
    }
    const query = searchParams.toString();
    return request<T>(`${path}${query ? `?${query}` : ''}`, { method: 'DELETE' });
  },
};
