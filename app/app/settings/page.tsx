import { Settings } from 'lucide-react';
import { EmptyModuleState } from '@/components/empty-module-state';
import { COPY } from '@/lib/copy';

export default function SettingsPage() {
  return <EmptyModuleState icon={Settings} {...COPY.emptyPages.settings} />;
}
