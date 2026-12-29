import type { ReactNode } from 'react';
import { AppShell } from '@/components/app-shell';
import { SAMPLE_BUSINESS } from '@/lib/sample-data';

export default function AppLayout({ children }: { children: ReactNode }) {
  return <AppShell business={SAMPLE_BUSINESS}>{children}</AppShell>;
}
