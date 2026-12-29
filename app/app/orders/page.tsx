import { ShoppingBag } from 'lucide-react';
import { EmptyModuleState } from '@/components/empty-module-state';
import { COPY } from '@/lib/copy';

export default function OrdersPage() {
  return <EmptyModuleState icon={ShoppingBag} {...COPY.emptyPages.orders} />;
}
