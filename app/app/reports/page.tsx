import { BarChart3 } from 'lucide-react';
import { EmptyModuleState } from '@/components/empty-module-state';
import { COPY } from '@/lib/copy';

export default function ReportsPage() {
  return <EmptyModuleState icon={BarChart3} {...COPY.emptyPages.reports} />;
}
