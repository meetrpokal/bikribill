import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const badgeVariants = cva(
  'inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border px-2 py-0.5 text-xs font-medium leading-tight',
  {
    variants: {
      variant: {
        default: 'border-border bg-muted text-foreground',
        sample: 'border-brand/25 bg-brand-soft text-brand',
        paid: 'border-status-paid-border bg-status-paid-bg text-status-paid',
        part_paid: 'border-status-part-paid-border bg-status-part-paid-bg text-status-part-paid',
        unpaid: 'border-status-unpaid-border bg-status-unpaid-bg text-status-unpaid',
        returned: 'border-status-returned-border bg-status-returned-bg text-status-returned',
        outline: 'border-border bg-card text-muted-foreground',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>, VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}
