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
  lg: 'text-2xl',
  md: 'text-base',
  sm: 'text-sm',
};

export function AmountDisplay({
  amount,
  className,
  colorize = true,
  currency = 'CAD',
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
