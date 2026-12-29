import { Boxes } from 'lucide-react';
import { EmptyModuleState } from '@/components/empty-module-state';
import { COPY } from '@/lib/copy';

export default function StockPage() {
  return <EmptyModuleState icon={Boxes} {...COPY.emptyPages.stock} />;
}
