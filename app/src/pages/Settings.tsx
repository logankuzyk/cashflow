import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { Tags, ExternalLink } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';

import { oauthApi } from '@/api/oauth';
import { PageHeader } from '@/components/layout/PageHeader';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardTitle } from '@/components/ui/Card';
import { Spinner } from '@/components/ui/Spinner';
import { useAuth } from '@/hooks/useAuth';
import { GOOGLE_CLIENT_ID } from '@/lib/constants';

const GIS_SRC = 'https://accounts.google.com/gsi/client';

function loadGsi(): Promise<typeof google> {
  if (typeof google !== 'undefined' && google.accounts?.oauth2) {
    return Promise.resolve(google);
  }
  return new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[src="${GIS_SRC}"]`);
    if (existing) existing.remove();

    const script = document.createElement('script');
    script.src = GIS_SRC;
    script.async = true;
    script.onload = () => {
      if (typeof google !== 'undefined' && google.accounts?.oauth2) {
        resolve(google);
      } else {
        reject(new Error('GIS script loaded but google namespace not available'));
      }
    };
    script.onerror = () => {
      reject(new Error('Failed to load Google Identity Services. Check if an ad blocker is preventing the script from loading.'));
    };
    document.head.appendChild(script);
  });
}

export default function SettingsPage() {
  const queryClient = useQueryClient();
  const { signOut, user } = useAuth();
  const [isConnecting, setIsConnecting] = useState(false);

  const { data: oauthStatus, isLoading } = useQuery({
    queryFn: () => oauthApi.status(),
    queryKey: ['oauth', 'status'],
  });

  const handleConnectDrive = async () => {
    setIsConnecting(true);
    try {
      const gsi = await loadGsi();
      const client = gsi.accounts.oauth2.initCodeClient({
        client_id: GOOGLE_CLIENT_ID,
        scope: 'https://www.googleapis.com/auth/drive.file',
        ux_mode: 'popup',
        ...(user?.email ? { login_hint: user.email } : {}),
        callback: async (response: { code?: string; error?: string }) => {
          if (response.code) {
            try {
              await oauthApi.storeToken(response.code);
              await queryClient.invalidateQueries({ queryKey: ['oauth', 'status'] });
              toast.success('Google Drive connected successfully');
            } catch (apiErr: unknown) {
              const errMsg = apiErr instanceof Error ? apiErr.message : String(apiErr);
              toast.error(errMsg || 'Failed to connect Google Drive');
            }
          } else {
            toast.error(response.error || 'Google Drive authorization was cancelled');
          }
          setIsConnecting(false);
        },
      });
      client.requestCode();
    } catch (outerErr: unknown) {
      const outerMsg = outerErr instanceof Error ? outerErr.message : String(outerErr);
      toast.error(outerMsg);
      setIsConnecting(false);
    }
  };

  return (
    <div>
      <PageHeader title="Settings" />

      <div className="space-y-4 max-w-lg">
        <Card>
          <CardTitle className="mb-3">Account</CardTitle>
          <CardContent>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium">{user?.displayName}</p>
                <p className="text-xs text-text-secondary">{user?.email}</p>
              </div>
              <Button variant="outline" size="sm" onClick={signOut}>
                Sign Out
              </Button>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardTitle className="mb-3">Google Drive</CardTitle>
          <CardContent>
            {isLoading ? (
              <Spinner />
            ) : (
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Badge variant={oauthStatus?.data?.isConnected ? 'success' : 'warning'}>
                    {oauthStatus?.data?.isConnected ? 'Connected' : 'Not Connected'}
                  </Badge>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleConnectDrive}
                  disabled={isConnecting}
                >
                  {isConnecting ? 'Connecting…' : oauthStatus?.data?.isConnected ? 'Reconnect' : 'Connect'}
                </Button>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardContent>
            <Link
              to="/categories"
              className="flex items-center justify-between py-1 text-sm text-text-primary hover:text-accent transition-colors"
            >
              <span className="flex items-center gap-2">
                <Tags size={16} />
                Manage Categories
              </span>
              <ExternalLink size={14} className="text-text-secondary" />
            </Link>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

declare global {
  const google: {
    accounts: {
      oauth2: {
        initCodeClient: (config: {
          callback: (response: { code?: string; error?: string }) => void;
          client_id: string;
          login_hint?: string;
          scope: string;
          ux_mode: string;
        }) => { requestCode: () => void };
      };
    };
  };
}
