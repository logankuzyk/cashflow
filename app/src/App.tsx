import { useState } from 'react';
import { RouterProvider } from '@tanstack/react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from 'sonner';
import { router } from './router';
import { AuthContext, useAuthProvider } from '@/hooks/useAuth';
import { OAuthContext, type OAuthState } from '@/hooks/useOAuthStatus';
import { Spinner } from '@/components/ui/Spinner';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: 3,
      refetchOnWindowFocus: false,
    },
    mutations: {
      retry: 1,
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
                    color: '#F5F5F5',
                    border: '1px solid #333333',
                    borderRadius: '12px',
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
