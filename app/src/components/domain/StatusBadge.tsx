import { Badge } from '@/components/ui/Badge';

const statusConfig: Record<string, { label: string; variant: 'success' | 'warning' | 'danger' | 'info' | 'default' }> = {
  confirmed: { label: 'Confirmed', variant: 'success' },
  draft: { label: 'Draft', variant: 'warning' },
  matched: { label: 'Matched', variant: 'success' },
  unmatched: { label: 'Unmatched', variant: 'danger' },
  pending: { label: 'Pending', variant: 'info' },
  processing: { label: 'Processing', variant: 'info' },
  processed: { label: 'Processed', variant: 'success' },
  error: { label: 'Error', variant: 'danger' },
  checking: { label: 'Checking', variant: 'default' },
  savings: { label: 'Savings', variant: 'default' },
  credit_card: { label: 'Credit Card', variant: 'default' },
  investment: { label: 'Investment', variant: 'default' },
};

type StatusBadgeProps = {
  status: string;
  className?: string;
};

export function StatusBadge({ status, className }: StatusBadgeProps) {
  const config = statusConfig[status] ?? { label: status, variant: 'default' as const };
  return (
    <Badge variant={config.variant} className={className}>
      {config.label}
    </Badge>
  );
}
