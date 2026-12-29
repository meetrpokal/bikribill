import { ShoppingCart } from 'lucide-react';
import { EmptyModuleState } from '@/components/empty-module-state';
import { COPY } from '@/lib/copy';

export default function PurchasesPage() {
  return <EmptyModuleState icon={ShoppingCart} {...COPY.emptyPages.purchases} />;
}
