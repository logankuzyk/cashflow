import { AlertTriangle } from 'lucide-react';

import { Button } from '@/components/ui/Button';

type OAuthBannerProps = {
  onReconnect: () => void;
};

export function OAuthBanner({ onReconnect }: OAuthBannerProps) {
  return (
    <div className="bg-danger/10 border-b border-danger/30 px-4 py-2.5 flex items-center justify-between">
      <div className="flex items-center gap-2 text-sm text-danger">
        <AlertTriangle size={16} />
        <span>Google Drive disconnected. Reconnect to continue using statements and receipts.</span>
      </div>
      <Button size="sm" variant="destructive" onClick={onReconnect}>
        Reconnect
      </Button>
    </div>
  );
}
