import Link from 'next/link';
import { LegalPageLayout } from '@/components/legal-page-layout';

export default function DataExportInfoPage() {
  return (
    <LegalPageLayout title="Data Export Information" updatedDate="30/12/2026">
      <p className="text-muted-foreground">
        Business owners can export their own business records (products, variants, customers, suppliers, invoices, credit notes, purchases, returns, payments, expenses, stock movements, import batches, and settlements) in machine-readable JSON format, strictly isolated to their <code>business_id</code>.
      </p>
      <p className="text-muted-foreground">
        GST working summaries and HSN reports can also be exported as CSV or Excel (<code>.xlsx</code>) from the GST Reports module.
      </p>
      <p>
        <Link href="/app/settings/data" className="text-brand font-medium hover:underline">
          Open Data Export &amp; Deletion Settings (login required) →
        </Link>
      </p>
    </LegalPageLayout>
  );
}
