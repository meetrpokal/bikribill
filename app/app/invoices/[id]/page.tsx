import { notFound } from 'next/navigation';
import { DirectInvoiceForm } from '@/components/direct-invoice-form';
import { RealInvoiceViewer } from '@/components/real-invoice-viewer';
import { requireActiveWorkspace } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import type { BankDetails, InvoiceRecord, Platform } from '@/lib/types';

export const dynamic = 'force-dynamic';

interface InvoiceDetailPageProps {
  params: Promise<{ id: string }>;
}

export default async function InvoiceDetailPage({ params }: InvoiceDetailPageProps) {
  const { id } = await params;
  const workspace = await requireActiveWorkspace(`/app/invoices/${id}`);
  const businessId = workspace.activeBusiness.id;
  const role = workspace.activeBusiness.role;
  const canCancel = role === 'owner' || role === 'admin';

  const supabase = await createClient();
  const { data: inv } = await supabase
    .from('invoices')
    .select('*')
    .eq('id', id)
    .eq('business_id', businessId)
    .maybeSingle();

  if (!inv) {
    notFound();
  }

  const { data: items } = await supabase
    .from('invoice_items')
    .select('*')
    .eq('invoice_id', inv.id)
    .eq('business_id', businessId)
    .order('created_at', { ascending: true });

  if (inv.status === 'draft') {
    const [
      { data: gstRegs },
      { data: customers },
      { data: states },
      { data: locations },
      { data: products },
      { data: variants },
      { data: taxRates },
    ] = await Promise.all([
      supabase.from('gst_registrations').select('id, gstin, legal_name, state_code, is_default').eq('business_id', businessId).eq('is_active', true),
      supabase.from('customers').select('id, name, state_code, gstin').eq('business_id', businessId).eq('is_active', true),
      supabase.from('states').select('code, name').eq('is_active', true).order('code', { ascending: true }),
      supabase.from('stock_locations').select('id, name').eq('business_id', businessId).eq('is_active', true),
      supabase.from('products').select('id, name, hsn_code, unit, tax_rate_id').eq('business_id', businessId),
      supabase.from('product_variants').select('id, product_id, sku, variant_label, selling_price_paise, selling_price_includes_gst').eq('business_id', businessId),
      supabase.from('tax_rates').select('id, label, rate_bps, effective_from, effective_to').order('rate_bps', { ascending: true }),
    ]);

    const prodMap = new Map((products ?? []).map((p) => [p.id, p]));
    const buyerSnap = (inv.buyer_snapshot ?? {}) as Record<string, string | undefined>;
    const invExtra = inv as unknown as { stock_location_id?: string | null };

    return (
      <div className="space-y-6">
        <h1 className="text-foreground text-2xl font-bold tracking-tight">
          Edit Draft Invoice {inv.invoice_number}
        </h1>
        <DirectInvoiceForm
          gstRegs={gstRegs ?? []}
          initialCustomers={customers ?? []}
          states={states ?? []}
          locations={locations ?? []}
          variants={(variants ?? []).flatMap((v) => {
            const p = prodMap.get(v.product_id);
            if (!p) return [];
            return [
              {
                id: v.id,
                sku: v.sku,
                product_name: p.name,
                variant_label: v.variant_label,
                hsn_code: p.hsn_code,
                unit: p.unit,
                tax_rate_id: p.tax_rate_id,
                selling_price_paise: v.selling_price_paise,
                selling_price_includes_gst: Boolean((v as { selling_price_includes_gst?: boolean }).selling_price_includes_gst),
              },
            ];
          })}
          taxRates={taxRates ?? []}
          todayIso={inv.invoice_date}
          initialDraft={{
            id: inv.id,
            gstRegistrationId: inv.gst_registration_id ?? '',
            customerId: inv.customer_id ?? '',
            walkInName: buyerSnap.name ?? '',
            walkInPhone: buyerSnap.phone ?? '',
            invoiceDate: inv.invoice_date,
            placeOfSupplyStateCode: inv.place_of_supply_state_code,
            stockLocationId: invExtra.stock_location_id ?? locations?.[0]?.id ?? '',
            notes: inv.notes ?? '',
            items: (items ?? []).map((it) => {
              const extra = it as unknown as { price_includes_gst?: boolean; discount_bps?: number };
              return {
                variantId: it.variant_id ?? '',
                productName: it.product_name,
                variantLabel: it.variant_label ?? '',
                hsnCode: it.hsn_code ?? '',
                unit: it.unit,
                taxRateId: it.tax_rate_id ?? '',
                quantity: String(it.quantity),
                priceRupees: (it.unit_price_paise / 100).toFixed(2),
                priceIncludesGst: Boolean(extra.price_includes_gst),
                discountPercent: String((extra.discount_bps ?? 0) / 100),
              };
            }),
          }}
        />
      </div>
    );
  }

  const sellerSnap = (inv.seller_snapshot ?? {}) as Record<string, string | null | undefined>;
  const buyerSnap = (inv.buyer_snapshot ?? {}) as Record<string, string | null | undefined>;
  const invExtra = inv as unknown as { document_title?: string; bank_snapshot?: Record<string, string | undefined>; platform_code?: string };
  const bankSnap = invExtra.bank_snapshot ?? {};

  const isSameState = (sellerSnap.state_code ?? '') === inv.place_of_supply_state_code;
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

  const platformMap: Record<string, Platform> = {
    amazon: 'amazon',
    flipkart: 'flipkart',
    meesho: 'meesho',
    direct: 'website',
    other: 'website',
  };

  const docRecord: InvoiceRecord = {
    id: inv.id,
    businessId: inv.business_id,
    invoiceNo: inv.invoice_number,
    invoiceDate: inv.invoice_date,
    dueDate: inv.due_date ?? inv.invoice_date,
    orderId: inv.order_id ?? 'Direct',
    platform: platformMap[invExtra.platform_code ?? 'direct'] ?? 'website',
    status: inv.status === 'cancelled' ? 'returned' : 'paid',
    placeOfSupplyState: buyerSnap.state_name ?? '',
    placeOfSupplyCode: inv.place_of_supply_state_code,
    seller: {
      name: sellerSnap.name ?? workspace.activeBusiness.name,
      addressLine1: sellerSnap.address_line1 ?? '',
      addressLine2: sellerSnap.address_line2 ?? '',
      city: sellerSnap.city ?? '',
      stateName: sellerSnap.state_name ?? '',
      stateCode: sellerSnap.state_code ?? '',
      pincode: sellerSnap.pincode ?? '',
      phone: sellerSnap.phone ?? '',
      email: sellerSnap.email ?? undefined,
      gstin: sellerSnap.gstin ?? null,
    },
    buyer: {
      name: buyerSnap.name ?? 'Walk-in Customer',
      addressLine1: buyerSnap.address_line1 ?? '',
      addressLine2: buyerSnap.address_line2 ?? '',
      city: buyerSnap.city ?? '',
      stateName: buyerSnap.state_name ?? '',
      stateCode: buyerSnap.state_code ?? inv.place_of_supply_state_code,
      pincode: buyerSnap.pincode ?? '',
      phone: buyerSnap.phone ?? '',
      gstin: buyerSnap.gstin ?? null,
    },
    items: lineModels,
    totals: {
      lines: lineModels,
      isSameState,
      taxablePaise: inv.taxable_paise,
      cgstPaise: inv.cgst_paise,
      sgstPaise: inv.sgst_paise,
      igstPaise: inv.igst_paise,
      taxTotalPaise: inv.cgst_paise + inv.sgst_paise + inv.igst_paise,
      subtotalBeforeRoundOffPaise: inv.taxable_paise + inv.cgst_paise + inv.sgst_paise + inv.igst_paise,
      roundOffPaise: inv.round_off_paise,
      grandTotalPaise: inv.total_paise,
    },
    paidPaise: 0,
    notes: inv.notes ?? undefined,
  };

  const bankDetails: BankDetails = {
    accountName: bankSnap.account_name ?? sellerSnap.name ?? '',
    bankName: bankSnap.bank_name ?? '—',
    accountNumber: bankSnap.account_number ?? '—',
    ifsc: bankSnap.ifsc_code ?? '—',
    branch: bankSnap.branch ?? '—',
    upiId: bankSnap.upi_id || undefined,
  };

  return (
    <RealInvoiceViewer
      invoice={docRecord}
      documentTitle={invExtra.document_title ?? 'Tax Invoice'}
      dbStatus={inv.status as 'final' | 'cancelled'}
      cancelReason={inv.cancel_reason}
      bank={bankDetails}
      signatoryLabel={sellerSnap.name ?? workspace.activeBusiness.name}
      canCancel={canCancel}
    />
  );
}
