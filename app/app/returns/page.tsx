import { RotateCcw } from 'lucide-react';
import { EmptyModuleState } from '@/components/empty-module-state';
import { COPY } from '@/lib/copy';

export default function ReturnsPage() {
  return <EmptyModuleState icon={RotateCcw} {...COPY.emptyPages.returns} />;
}
