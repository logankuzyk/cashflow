import { Card } from '@/components/ui/Card';
import { cn } from '@/lib/cn';

type MetricCardProps = {
  label: string;
  value: string;
  valueColor?: 'accent' | 'danger' | 'default';
  onClick?: () => void;
};

const colorClasses = {
  accent: 'text-accent',
  danger: 'text-danger',
  default: 'text-text-primary',
};

export function MetricCard({ label, onClick, value, valueColor = 'default' }: MetricCardProps) {
  return (
    <Card
      className={cn(
        'min-w-[140px] flex-shrink-0',
        onClick && 'cursor-pointer hover:border-accent/50 transition-colors',
      )}
      onClick={onClick}
    >
      <p className="text-xs text-text-secondary mb-1">{label}</p>
      <p className={cn('text-xl font-mono font-semibold', colorClasses[valueColor])}>
        {value}
      </p>
    </Card>
  );
}
