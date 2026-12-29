import { CheckCircle2, Clock3, RotateCcw, AlertCircle } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { COPY } from '@/lib/copy';
import type { InvoiceStatus } from '@/lib/types';

interface StatusBadgeProps {
  status: InvoiceStatus;
}

const STATUS_ICON = {
  paid: CheckCircle2,
  part_paid: Clock3,
  unpaid: AlertCircle,
  returned: RotateCcw,
} as const;

/**
 * Always communicates status using text + icon + colour (never colour alone).
 */
export function StatusBadge({ status }: StatusBadgeProps) {
  const Icon = STATUS_ICON[status];
  return (
    <Badge variant={status}>
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{COPY.statuses[status]}</span>
    </Badge>
  );
}
