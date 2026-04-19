import { cva, type VariantProps } from 'class-variance-authority';
import { type HTMLAttributes } from 'react';

import { cn } from '@/lib/cn';

const badgeVariants = cva(
  'inline-flex items-center rounded-pill px-2.5 py-0.5 text-xs font-medium',
  {
    defaultVariants: {
      variant: 'default',
    },
    variants: {
      variant: {
        accent: 'bg-accent-muted text-accent',
        danger: 'bg-danger/15 text-danger',
        default: 'bg-bg-elevated text-text-secondary',
        info: 'bg-blue-500/15 text-blue-400',
        success: 'bg-accent-muted text-accent',
        warning: 'bg-warning/15 text-warning',
      },
    },
  },
);

type BadgeProps = HTMLAttributes<HTMLSpanElement> & VariantProps<typeof badgeVariants>;

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ className, variant }))} {...props} />;
}
