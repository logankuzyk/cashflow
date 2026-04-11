import { createContext, useContext } from 'react';

export type OAuthState = {
  isConnected: boolean;
  isOAuthError: boolean;
  setOAuthError: (error: boolean) => void;
};

export const OAuthContext = createContext<OAuthState>({
  isConnected: false,
  isOAuthError: false,
  setOAuthError: () => {},
});

export function useOAuthStatus() {
  return useContext(OAuthContext);
}
