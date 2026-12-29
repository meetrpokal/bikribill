import { Package } from 'lucide-react';
import { EmptyModuleState } from '@/components/empty-module-state';
import { COPY } from '@/lib/copy';

export default function ProductsPage() {
  return <EmptyModuleState icon={Package} {...COPY.emptyPages.products} />;
}
