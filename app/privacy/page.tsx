import Link from 'next/link';
import { LegalPageLayout } from '@/components/legal-page-layout';

export default function PrivacyPolicyPage() {
  return (
    <LegalPageLayout title="Privacy Policy" updatedDate="30/12/2026">
      <div className="border-status-part-paid-border bg-status-part-paid-bg text-status-part-paid rounded-md border px-4 py-2.5 text-xs">
        <strong>Notice:</strong> This is a draft privacy policy prepared for launch review. It is not legal advice and must be reviewed by a qualified lawyer before commercial launch.
      </div>

      <section className="space-y-2">
        <h2 className="text-base font-semibold">1. Operator Information</h2>
        <p className="text-muted-foreground">
          Operated by: <strong>[LEGAL ENTITY NAME PLACEHOLDER]</strong>, registered at <strong>[REGISTERED BUSINESS ADDRESS PLACEHOLDER]</strong>. Privacy contact: <strong>[SUPPORT_EMAIL_PLACEHOLDER]</strong>.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-semibold">2. Information Stored in BikriBill</h2>
        <ul className="text-muted-foreground list-disc space-y-1 pl-5">
          <li><strong>Account &amp; authentication data:</strong> Name, email address, and encrypted password managed by Supabase Auth.</li>
          <li><strong>Business information:</strong> Business name, legal name, phone, address, state, pincode, GSTIN or enrolment number, selling accounts, and invoice prefixes.</li>
          <li><strong>Customer &amp; supplier records:</strong> Name, phone, email, address, state, pincode, and GSTIN (for marketplace buyers, only GST-necessary details are stored).</li>
          <li><strong>Financial &amp; GST records:</strong> Products, stock movements, sales invoices, credit notes, purchases, supplier returns, payments, expenses, settlements, and GST working summaries.</li>
          <li><strong>Marketplace import files:</strong> Uploaded CSV/XLSX reports stored in private storage scoped strictly to each business folder (<code>business_id/</code>).</li>
        </ul>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-semibold">3. How Authentication &amp; Data Protection Work</h2>
        <p className="text-muted-foreground">
          Every business record carries a <code>business_id</code> and is protected by PostgreSQL Row Level Security (RLS). Users can only access businesses where they are active members with an authorized role (Owner, Admin, Staff, or Accountant). Logged-out visitors cannot read or modify private business data. Secrets and database credentials are stored only on the server and are never sent to browser code.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-semibold">4. Data Export &amp; Account Deletion</h2>
        <p className="text-muted-foreground">
          Authorized business owners can export business records from <Link href="/data-export" className="text-brand hover:underline">Data Export Information</Link> or submit an account deletion request via <Link href="/account-deletion" className="text-brand hover:underline">Account Deletion Request</Link>. Statutory accounting and GST records may be subject to legal retention periods (verify exact requirements with your CA and legal advisor).
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-semibold">5. Data Retention</h2>
        <p className="text-muted-foreground">
          Financial records, finalized invoices, credit notes, stock movements, and audit logs are preserved as immutable business history and are not automatically erased upon request without review. Final retention timelines will be finalized at <strong>[RETENTION_POLICY_PLACEHOLDER]</strong>.
        </p>
      </section>
    </LegalPageLayout>
  );
}
