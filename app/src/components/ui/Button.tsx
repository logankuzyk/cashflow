import { cva, type VariantProps } from 'class-variance-authority';
import { forwardRef, type ButtonHTMLAttributes } from 'react';

import { cn } from '@/lib/cn';

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:pointer-events-none disabled:opacity-50',
  {
    defaultVariants: {
      size: 'default',
      variant: 'default',
    },
    variants: {
      size: {
        default: 'h-10 px-5 text-sm rounded-pill',
        icon: 'h-10 w-10 rounded-full',
        lg: 'h-12 px-8 text-base rounded-pill',
        sm: 'h-8 px-3 text-xs rounded-pill',
      },
      variant: {
        default: 'bg-accent text-text-on-accent hover:bg-accent/90',
        destructive: 'bg-danger text-white hover:bg-danger/90',
        ghost: 'text-text-secondary hover:bg-bg-elevated hover:text-text-primary',
        link: 'text-accent underline-offset-4 hover:underline',
        outline: 'border border-border bg-transparent text-text-primary hover:bg-bg-elevated',
      },
    },
  },
);

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> &
  VariantProps<typeof buttonVariants>;

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, size, variant, ...props }, ref) => (
    <button
      className={cn(buttonVariants({ className, size, variant }))}
      ref={ref}
      {...props}
    />
  ),
);
Button.displayName = 'Button';

export { buttonVariants };
