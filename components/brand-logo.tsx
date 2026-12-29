import { Receipt } from 'lucide-react';
import { COPY } from '@/lib/copy';
import { cn } from '@/lib/utils';

interface BrandLogoProps {
  tone?: 'dark' | 'light';
  className?: string;
}

export function BrandLogo({ tone = 'dark', className }: BrandLogoProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-2 text-lg font-bold tracking-tight',
        tone === 'light' ? 'text-sidebar-text' : 'text-foreground',
        className
      )}
    >
      <span
        className={cn(
          'inline-flex h-7 w-7 items-center justify-center rounded-md',
          tone === 'light' ? 'bg-brand text-white' : 'bg-brand text-white'
        )}
        aria-hidden="true"
      >
        <Receipt className="h-4 w-4" strokeWidth={2.2} />
      </span>
      <span>{COPY.brand.name}</span>
    </span>
  );
}
