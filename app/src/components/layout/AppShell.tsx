import { useNavigate } from '@tanstack/react-router';
import { type ReactNode, useCallback } from 'react';

import { ErrorBoundary } from '@/components/ui/ErrorBoundary';
import { OfflineBanner } from '@/components/ui/OfflineBanner';
import { useOAuthStatus } from '@/hooks/useOAuthStatus';

import { BottomBar } from './BottomBar';
import { OAuthBanner } from './OAuthBanner';
import { Sidebar } from './Sidebar';

type AppShellProps = {
  children: ReactNode;
};

export function AppShell({ children }: AppShellProps) {
  const navigate = useNavigate();
  const { isOAuthError } = useOAuthStatus();

  const handleUpload = useCallback(
    (type: 'statement' | 'receipt') => {
      if (type === 'statement') {
        navigate({ search: { upload: true }, to: '/statements' });
      } else {
        navigate({ search: { upload: true }, to: '/receipts' });
      }
    },
    [navigate],
  );

  const handleReconnect = useCallback(() => {
    navigate({ to: '/settings' });
  }, [navigate]);

  return (
    <div className="min-h-screen bg-bg-primary">
      <Sidebar />

      <div className="md:ml-60">
        <OfflineBanner />
        {isOAuthError && <OAuthBanner onReconnect={handleReconnect} />}

        <main className="max-w-content mx-auto px-4 py-6 pb-24 md:pb-6">
          <ErrorBoundary level="page">
            {children}
          </ErrorBoundary>
        </main>
      </div>

      <BottomBar onUpload={handleUpload} />
    </div>
  );
}
