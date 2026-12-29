import { Wallet } from 'lucide-react';
import { EmptyModuleState } from '@/components/empty-module-state';
import { COPY } from '@/lib/copy';

export default function ExpensesPage() {
  return <EmptyModuleState icon={Wallet} {...COPY.emptyPages.expenses} />;
}
