import { LegalPageLayout } from '@/components/legal-page-layout';

export default function ContactPage() {
  return (
    <LegalPageLayout title="Contact Us" updatedDate="30/12/2026">
      <p className="text-muted-foreground">
        Replace the placeholders below with verified business contact information before public launch.
      </p>
      <div className="border-border bg-page space-y-2 rounded-md border p-4 text-sm">
        <p><strong>Business Name:</strong> [LEGAL ENTITY NAME PLACEHOLDER]</p>
        <p><strong>Support Email:</strong> [SUPPORT_EMAIL_PLACEHOLDER]</p>
        <p><strong>Privacy / Grievance Contact:</strong> [GRIEVANCE_OFFICER_PLACEHOLDER]</p>
        <p><strong>Address:</strong> [REGISTERED BUSINESS ADDRESS PLACEHOLDER]</p>
        <p><strong>Support Hours:</strong> [SUPPORT_HOURS_PLACEHOLDER]</p>
      </div>
    </LegalPageLayout>
  );
}
