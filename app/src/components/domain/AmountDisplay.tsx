import { cn } from '@/lib/cn';
import { formatCurrency } from '@/lib/format';

type AmountDisplayProps = {
  amount: number;
  currency?: string;
  className?: string;
  colorize?: boolean;
  size?: 'sm' | 'md' | 'lg';
};

const sizeClasses = {
  sm: 'text-sm',
  md: 'text-base',
  lg: 'text-2xl',
};

export function AmountDisplay({
  amount,
  currency = 'CAD',
  className,
  colorize = true,
  size = 'md',
}: AmountDisplayProps) {
  return (
    <span
      className={cn(
        'font-mono font-medium',
        sizeClasses[size],
        colorize && (amount >= 0 ? 'text-accent' : 'text-danger'),
        className,
      )}
    >
      {formatCurrency(amount, currency)}
    </span>
  );
}
