import { forwardRef, type SelectHTMLAttributes } from 'react';
import { cn } from '@/lib/cn';

type SelectProps = SelectHTMLAttributes<HTMLSelectElement> & {
  error?: string;
  options: Array<{ value: string; label: string }>;
  placeholder?: string;
};

export const Select = forwardRef<HTMLSelectElement, SelectProps>(
  ({ className, error, options, placeholder, ...props }, ref) => (
    <div className="w-full">
      <select
        ref={ref}
        className={cn(
          'w-full bg-transparent border-b-2 px-0 py-2 text-sm text-text-primary focus:outline-none transition-colors appearance-none cursor-pointer',
          error
            ? 'border-danger focus:border-danger'
            : 'border-border focus:border-accent',
          className,
        )}
        {...props}
      >
        {placeholder && (
          <option value="" className="bg-bg-card text-text-secondary">
            {placeholder}
          </option>
        )}
        {options.map((opt) => (
          <option key={opt.value} value={opt.value} className="bg-bg-card">
            {opt.label}
          </option>
        ))}
      </select>
      {error && <p className="mt-1 text-xs text-danger">{error}</p>}
    </div>
  ),
);
Select.displayName = 'Select';
