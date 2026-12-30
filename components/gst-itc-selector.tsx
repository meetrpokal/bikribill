'use client';

import { useTransition } from 'react';
import { updatePurchaseItcAction } from '@/app/actions/gst-reports';

export function GstItcSelector({
  purchaseId,
  value,
  disabled,
}: {
  purchaseId: string;
  value: 'yes' | 'no' | 'ask_ca';
  disabled: boolean;
}) {
  const [pending, startTransition] = useTransition();

  return (
    <select
      aria-label="ITC eligibility"
      disabled={disabled || pending}
      value={value}
      onChange={(e) => {
        const next = e.target.value as 'yes' | 'no' | 'ask_ca';
        startTransition(async () => {
          await updatePurchaseItcAction(purchaseId, next);
        });
      }}
      className="border-input bg-background h-8 rounded-md border px-2 text-xs"
    >
      <option value="ask_ca">Ask CA (unconfirmed)</option>
      <option value="yes">Eligible (Yes)</option>
      <option value="no">Ineligible (No)</option>
    </select>
  );
}
