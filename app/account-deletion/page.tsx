import Link from 'next/link';
import { LegalPageLayout } from '@/components/legal-page-layout';

export default function AccountDeletionInfoPage() {
  return (
    <LegalPageLayout title="Account Deletion Request" updatedDate="30/12/2026">
      <p className="text-muted-foreground">
        To protect financial integrity and statutory GST/accounting record-keeping, submitting an account deletion request does <strong>not</strong> immediately or automatically delete finalized invoices, ledgers, stock movements, or audit history.
      </p>
      <ul className="text-muted-foreground list-disc space-y-1 pl-5">
        <li>Only an authenticated business owner can submit a deletion request for their business.</li>
        <li>Owners are strongly encouraged to download a complete data export first.</li>
        <li>Every request is recorded with status <code>pending</code> and requires manual review before any irreversible action is performed.</li>
        <li>Audit logs and legally required business records may need to be retained for applicable statutory periods (consult your CA or legal advisor).</li>
      </ul>
      <p>
        <Link href="/app/settings/data" className="text-brand font-medium hover:underline">
          Submit or view an Account Deletion Request (login required) →
        </Link>
      </p>
    </LegalPageLayout>
  );
}
