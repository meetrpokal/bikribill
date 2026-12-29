import { CreditCard } from 'lucide-react';
import { EmptyModuleState } from '@/components/empty-module-state';
import { COPY } from '@/lib/copy';

export default function PaymentsPage() {
  return <EmptyModuleState icon={CreditCard} {...COPY.emptyPages.payments} />;
}
