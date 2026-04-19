import { api } from './client';

export type OAuthStatus = {
  isConnected: boolean;
  scopes?: string[];
  expiresAt?: string;
};

export const oauthApi = {
  status() {
    return api.get<{ data: OAuthStatus }>('/oauth/status');
  },
  storeToken(authorizationCode: string) {
    return api.post<{ data: unknown }>('/oauth/store-token', { authorizationCode });
  },
};
