import { notFound } from 'next/navigation';
import { CreditNoteViewer } from '@/components/credit-note-viewer';
import { requireActiveWorkspace } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import type { InvoiceRecord } from '@/lib/types';

export const dynamic = 'force-dynamic';

export default async function CreditNoteDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const workspace = await requireActiveWorkspace(`/app/credit-notes/${id}`);
  const supabase = await createClient();

  const { data: cn } = await supabase
    .from('credit_notes')
    .select('*')
    .eq('id', id)
    .eq('business_id', workspace.activeBusiness.id)
    .maybeSingle();

  if (!cn) notFound();

  const [{ data: items }, { data: refundRow }] = await Promise.all([
    supabase
      .from('credit_note_items')
      .select('*')
      .eq('credit_note_id', cn.id)
      .eq('business_id', workspace.activeBusiness.id),
    supabase
      .from('credit_note_refund_balances')
      .select('refunded_paise, refundable_paise, refund_status')
      .eq('credit_note_id', cn.id)
      .eq('business_id', workspace.activeBusiness.id)
      .maybeSingle(),
  ]);

  const sellerSnap = (cn.seller_snapshot ?? {}) as Record<string, string | null | undefined>;
  const buyerSnap = (cn.buyer_snapshot ?? {}) as Record<string, string | null | undefined>;
  const isSameState = (sellerSnap.state_code ?? '') === cn.place_of_supply_state_code;

  const lineModels = (items ?? []).map((it) => ({
    id: it.id,
    name: it.product_name,
    variant: it.variant_label ?? '',
    hsn: it.hsn_code ?? '—',
    quantity: Number(it.quantity),
    unitPricePaise: it.unit_price_paise,
    taxRateId: it.tax_rate_id ?? '',
    taxRateBps: it.tax_rate_bps,
    taxablePaise: it.taxable_paise,
    cgstPaise: it.cgst_paise,
    sgstPaise: it.sgst_paise,
    igstPaise: it.igst_paise,
    taxTotalPaise: it.cgst_paise + it.sgst_paise + it.igst_paise,
    lineTotalPaise: it.line_total_paise,
  }));

  const doc: InvoiceRecord = {
    id: cn.id,
    businessId: cn.business_id,
    invoiceNo: cn.credit_note_number,
    invoiceDate: cn.credit_note_date,
    dueDate: cn.credit_note_date,
    orderId: 'Credit Note',
    platform: 'website',
    status: 'returned',
    placeOfSupplyState: buyerSnap.state_name ?? '',
    placeOfSupplyCode: cn.place_of_supply_state_code,
    seller: {
      name: sellerSnap.name ?? workspace.activeBusiness.name,
      addressLine1: sellerSnap.address_line1 ?? '',
      addressLine2: sellerSnap.address_line2 ?? '',
      city: sellerSnap.city ?? '',
      stateName: sellerSnap.state_name ?? '',
      stateCode: sellerSnap.state_code ?? '',
      pincode: sellerSnap.pincode ?? '',
      phone: sellerSnap.phone ?? '',
      gstin: sellerSnap.gstin ?? null,
    },
    buyer: {
      name: buyerSnap.name ?? 'Customer',
      addressLine1: buyerSnap.address_line1 ?? '',
      addressLine2: buyerSnap.address_line2 ?? '',
      city: buyerSnap.city ?? '',
      stateName: buyerSnap.state_name ?? '',
      stateCode: buyerSnap.state_code ?? cn.place_of_supply_state_code,
      pincode: buyerSnap.pincode ?? '',
      phone: buyerSnap.phone ?? '',
      gstin: buyerSnap.gstin ?? null,
    },
    items: lineModels,
    totals: {
      lines: lineModels,
      isSameState,
      taxablePaise: cn.taxable_paise,
      cgstPaise: cn.cgst_paise,
      sgstPaise: cn.sgst_paise,
      igstPaise: cn.igst_paise,
      taxTotalPaise: cn.cgst_paise + cn.sgst_paise + cn.igst_paise,
      subtotalBeforeRoundOffPaise: cn.taxable_paise + cn.cgst_paise + cn.sgst_paise + cn.igst_paise,
      roundOffPaise: cn.round_off_paise,
      grandTotalPaise: cn.total_paise,
    },
    paidPaise: 0,
    notes: cn.reason ?? undefined,
  };

  return (
    <CreditNoteViewer
      creditNote={doc}
      priorFyWarning={cn.prior_fy_warning}
      settlementMode={cn.settlement_mode}
      refundedPaise={refundRow?.refunded_paise ?? 0}
      refundablePaise={refundRow?.refundable_paise ?? 0}
      refundStatus={(refundRow?.refund_status ?? 'not_applicable') as 'none' | 'partial' | 'refunded' | 'not_applicable'}
      bank={{ accountName: sellerSnap.name ?? '', bankName: '—', accountNumber: '—', ifsc: '—', branch: '—' }}
    />
  );
}
