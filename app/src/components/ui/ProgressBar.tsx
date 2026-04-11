import { cn } from '@/lib/cn';

type ProgressBarProps = {
  value: number;
  max: number;
  className?: string;
  colorOverride?: string;
};

export function ProgressBar({ value, max, className, colorOverride }: ProgressBarProps) {
  const pct = Math.min(100, (value / Math.max(max, 1)) * 100);
  const isOver = value > max;

  return (
    <div className={cn('w-full h-2 bg-bg-elevated rounded-full overflow-hidden', className)}>
      <div
        className={cn(
          'h-full rounded-full transition-all duration-500 ease-out',
          colorOverride ?? (isOver ? 'bg-danger' : 'bg-accent'),
        )}
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}
