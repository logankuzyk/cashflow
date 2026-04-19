import { cn } from '@/lib/cn';

type SpinnerProps = {
  className?: string;
  size?: 'sm' | 'md' | 'lg';
};

const sizes = {
  lg: 'h-8 w-8',
  md: 'h-6 w-6',
  sm: 'h-4 w-4',
};

export function Spinner({ className, size = 'md' }: SpinnerProps) {
  return (
    <div
      className={cn(
        'animate-spin rounded-full border-2 border-border border-t-accent',
        sizes[size],
        className,
      )}
    />
  );
}
