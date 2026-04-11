import { api } from './client';

export type OAuthStatus = {
  isConnected: boolean;
  scopes?: string[];
  expiresAt?: string;
};

export const oauthApi = {
  storeToken(authorizationCode: string) {
    return api.post<{ data: unknown }>('/oauth/store-token', { authorizationCode });
  },
  status() {
    return api.get<{ data: OAuthStatus }>('/oauth/status');
  },
};
