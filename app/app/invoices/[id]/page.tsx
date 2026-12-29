import { notFound } from 'next/navigation';
import { InvoiceViewer } from '@/components/invoice-viewer';
import { getSampleInvoiceById, SAMPLE_BUSINESS } from '@/lib/sample-data';

interface InvoiceDetailPageProps {
  params: Promise<{ id: string }>;
}

export default async function InvoiceDetailPage({ params }: InvoiceDetailPageProps) {
  const { id } = await params;
  const invoice = getSampleInvoiceById(id);

  if (!invoice) {
    notFound();
  }

  return (
    <InvoiceViewer
      invoice={invoice}
      bank={SAMPLE_BUSINESS.bank}
      signatoryLabel={SAMPLE_BUSINESS.signatoryLabel}
    />
  );
}
