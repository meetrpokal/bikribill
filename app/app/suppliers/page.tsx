import { Truck } from 'lucide-react';
import { EmptyModuleState } from '@/components/empty-module-state';
import { COPY } from '@/lib/copy';

export default function SuppliersPage() {
  return <EmptyModuleState icon={Truck} {...COPY.emptyPages.suppliers} />;
}
