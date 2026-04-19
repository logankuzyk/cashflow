import { Badge } from '@/components/ui/Badge';

const statusConfig: Record<string, { label: string; variant: 'success' | 'warning' | 'danger' | 'info' | 'default' }> = {
  checking: { label: 'Checking', variant: 'default' },
  confirmed: { label: 'Confirmed', variant: 'success' },
  credit_card: { label: 'Credit Card', variant: 'default' },
  draft: { label: 'Draft', variant: 'warning' },
  error: { label: 'Error', variant: 'danger' },
  investment: { label: 'Investment', variant: 'default' },
  matched: { label: 'Matched', variant: 'success' },
  pending: { label: 'Pending', variant: 'info' },
  processed: { label: 'Processed', variant: 'success' },
  processing: { label: 'Processing', variant: 'info' },
  savings: { label: 'Savings', variant: 'default' },
  unmatched: { label: 'Unmatched', variant: 'danger' },
};

type StatusBadgeProps = {
  status: string;
  className?: string;
};

export function StatusBadge({ className, status }: StatusBadgeProps) {
  const config = statusConfig[status] ?? { label: status, variant: 'default' as const };
  return (
    <Badge variant={config.variant} className={className}>
      {config.label}
    </Badge>
  );
}
