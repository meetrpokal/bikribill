import type { ReactNode } from 'react';
import { AppShell } from '@/components/app-shell';
import { requireActiveWorkspace } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export default async function AppLayout({ children }: { children: ReactNode }) {
  const workspace = await requireActiveWorkspace('/app');

  return (
    <AppShell
      user={workspace.user}
      businesses={workspace.businesses}
      activeBusiness={workspace.activeBusiness}
    >
      {children}
    </AppShell>
  );
}
