import { Users } from 'lucide-react';
import { EmptyModuleState } from '@/components/empty-module-state';
import { COPY } from '@/lib/copy';

export default function CustomersPage() {
  return <EmptyModuleState icon={Users} {...COPY.emptyPages.customers} />;
}
