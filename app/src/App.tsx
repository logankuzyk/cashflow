import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider } from '@tanstack/react-router';
import { useState } from 'react';
import { Toaster } from 'sonner';

import { Spinner } from '@/components/ui/Spinner';
import { AuthContext, useAuthProvider } from '@/hooks/useAuth';
import { OAuthContext, type OAuthState } from '@/hooks/useOAuthStatus';

import { router } from './router';

const queryClient = new QueryClient({
  defaultOptions: {
    mutations: {
      retry: 1,
    },
    queries: {
      refetchOnWindowFocus: false,
      retry: 3,
      staleTime: 30_000,
    },
  },
});

export default function App() {
  const authState = useAuthProvider();
  const [isOAuthError, setOAuthError] = useState(false);

  const oauthState: OAuthState = {
    isConnected: !isOAuthError,
    isOAuthError,
    setOAuthError,
  };

  return (
    <QueryClientProvider client={queryClient}>
      <AuthContext.Provider value={authState}>
        <OAuthContext.Provider value={oauthState}>
          {authState.isLoading ? (
            <div className="flex items-center justify-center min-h-screen bg-bg-primary">
              <Spinner size="lg" />
            </div>
          ) : (
            <>
              <RouterProvider router={router} />
              <Toaster
                position="bottom-right"
                toastOptions={{
                  style: {
                    background: '#2E2E2E',
                    border: '1px solid #333333',
                    borderRadius: '12px',
                    color: '#F5F5F5',
                    fontFamily: 'Inter, system-ui, sans-serif',
                  },
                }}
                theme="dark"
              />
            </>
          )}
        </OAuthContext.Provider>
      </AuthContext.Provider>
    </QueryClientProvider>
  );
}
