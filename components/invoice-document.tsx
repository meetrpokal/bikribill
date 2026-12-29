import { StatusBadge } from '@/components/status-badge';
import { COPY } from '@/lib/copy';
import { formatDateIN } from '@/lib/date';
import { amountInWordsINR, formatINR, formatSignedINR, formatTaxRatePercent } from '@/lib/money';
import type { BankDetails, InvoiceRecord, PaperSize } from '@/lib/types';
import { cn } from '@/lib/utils';

interface InvoiceDocumentProps {
  invoice: InvoiceRecord;
  bank: BankDetails;
  signatoryLabel: string;
  paperSize?: PaperSize;
  /** Compact mode renders the live HTML preview inside the public home page hero. */
  previewMode?: boolean;
}

export function InvoiceDocument({
  invoice,
  bank,
  signatoryLabel,
  paperSize = 'a4',
  previewMode = false,
}: InvoiceDocumentProps) {
  const { totals } = invoice;
  const isThermal = paperSize === 'thermal-4x6';
  const isA5 = paperSize === 'a5';
  const balanceDuePaise =
    invoice.status === 'returned' ? 0 : Math.max(0, totals.grandTotalPaise - invoice.paidPaise);

  if (isThermal && !previewMode) {
    return (
      <article
        data-paper-size="thermal-4x6"
        className="print-sheet border-border bg-card text-foreground mx-auto w-full max-w-[384px] rounded-md border p-4 text-[11px] leading-snug shadow-sm"
      >
        <div className="border-border-strong border-b border-dashed pb-2.5 text-center">
          <p className="text-muted-foreground text-[10px] font-semibold tracking-wider uppercase">
            {COPY.invoiceView.taxInvoiceLabel}
          </p>
          <h2 className="text-foreground mt-0.5 text-sm font-bold">{invoice.seller.name}</h2>
          <p className="text-muted-foreground text-[10px]">
            {invoice.seller.city}, {invoice.seller.stateName} ({invoice.seller.stateCode}) —{' '}
            {invoice.seller.pincode}
          </p>
          {invoice.seller.gstin && (
            <p className="text-foreground text-[10px] font-medium tabular-nums">
              {COPY.invoiceView.parties.gstin}: {invoice.seller.gstin}
            </p>
          )}
        </div>

        <div className="border-border-strong grid grid-cols-2 gap-x-2 gap-y-1 border-b border-dashed py-2 text-[10px]">
          <div>
            <span className="text-muted-foreground">{COPY.invoiceView.meta.invoiceNo}:</span>{' '}
            <span className="font-semibold tabular-nums">{invoice.invoiceNo}</span>
          </div>
          <div className="text-right">
            <span className="text-muted-foreground">{COPY.invoiceView.meta.invoiceDate}:</span>{' '}
            <span className="font-semibold tabular-nums">{formatDateIN(invoice.invoiceDate)}</span>
          </div>
          <div>
            <span className="text-muted-foreground">{COPY.invoiceView.meta.platform}:</span>{' '}
            <span className="font-medium">{COPY.platforms[invoice.platform]}</span>
          </div>
          <div className="text-right">
            <span className="text-muted-foreground">{COPY.invoiceView.meta.orderId}:</span>{' '}
            <span className="font-medium tabular-nums">{invoice.orderId}</span>
          </div>
          <div className="col-span-2">
            <span className="text-muted-foreground">{COPY.invoiceView.meta.placeOfSupply}:</span>{' '}
            <span className="font-medium">
              {invoice.placeOfSupplyState} ({invoice.placeOfSupplyCode})
            </span>
          </div>
        </div>

        <div className="border-border-strong border-b border-dashed py-2 text-[10px]">
          <p className="text-muted-foreground font-semibold uppercase">
            {COPY.invoiceView.parties.buyer}
          </p>
          <p className="text-foreground font-semibold">{invoice.buyer.name}</p>
          <p className="text-muted-foreground">
            {invoice.buyer.addressLine1}, {invoice.buyer.city}, {invoice.buyer.stateName} —{' '}
            {invoice.buyer.pincode}
          </p>
          <p className="text-muted-foreground">
            {invoice.buyer.gstin
              ? `${COPY.invoiceView.parties.gstin}: ${invoice.buyer.gstin}`
              : COPY.invoiceView.parties.unregistered}
          </p>
        </div>

        <div className="border-border-strong border-b border-dashed py-2">
          <div className="text-muted-foreground mb-1 flex justify-between text-[10px] font-semibold uppercase">
            <span>{COPY.invoiceView.table.item}</span>
            <span>{COPY.invoiceView.table.total}</span>
          </div>
          <div className="space-y-1.5">
            {totals.lines.map((line) => (
              <div key={line.id} className="space-y-0.5 text-[10px]">
                <div className="flex items-start justify-between gap-2">
                  <span className="text-foreground font-medium">
                    {line.name}
                    {line.variant !== 'Standard' ? ` (${line.variant})` : ''}
                  </span>
                  <span className="shrink-0 font-semibold tabular-nums">
                    {formatINR(line.lineTotalPaise)}
                  </span>
                </div>
                <div className="text-muted-foreground flex justify-between tabular-nums">
                  <span>
                    HSN {line.hsn} · {line.quantity} × {formatINR(line.unitPricePaise)}
                  </span>
                  <span>
                    {totals.isSameState ? 'CGST+SGST' : 'IGST'}{' '}
                    {formatTaxRatePercent(line.taxRateBps)} ({formatINR(line.taxTotalPaise)})
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="border-border-strong space-y-1 border-b border-dashed py-2 text-[10px] tabular-nums">
          <div className="flex justify-between">
            <span className="text-muted-foreground">{COPY.invoiceView.totals.taxableSubtotal}</span>
            <span>{formatINR(totals.taxablePaise)}</span>
          </div>
          {totals.isSameState ? (
            <>
              <div className="flex justify-between">
                <span className="text-muted-foreground">{COPY.invoiceView.totals.cgst}</span>
                <span>{formatINR(totals.cgstPaise)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">{COPY.invoiceView.totals.sgst}</span>
                <span>{formatINR(totals.sgstPaise)}</span>
              </div>
            </>
          ) : (
            <div className="flex justify-between">
              <span className="text-muted-foreground">{COPY.invoiceView.totals.igst}</span>
              <span>{formatINR(totals.igstPaise)}</span>
            </div>
          )}
          <div className="flex justify-between">
            <span className="text-muted-foreground">{COPY.invoiceView.totals.roundOff}</span>
            <span>{formatSignedINR(totals.roundOffPaise)}</span>
          </div>
          <div className="border-border text-foreground flex justify-between border-t pt-1 text-xs font-bold">
            <span>{COPY.invoiceView.totals.grandTotal}</span>
            <span>{formatINR(totals.grandTotalPaise)}</span>
          </div>
        </div>

        <p className="text-muted-foreground py-2 text-[10px] leading-snug">
          <span className="text-foreground font-semibold">
            {COPY.invoiceView.totals.amountInWords}:
          </span>{' '}
          {amountInWordsINR(totals.grandTotalPaise)}
        </p>

        <div className="border-border-strong text-muted-foreground border-t border-dashed pt-2 text-center text-[10px]">
          <p className="text-foreground font-semibold">
            {COPY.invoiceView.signature.forPrefix} {signatoryLabel}
          </p>
          <p className="mt-0.5">{COPY.invoiceView.signature.computerGenerated}</p>
        </div>
      </article>
    );
  }

  return (
    <article
      data-paper-size={paperSize}
      className={cn(
        'print-sheet border-border bg-card text-foreground mx-auto w-full rounded-md border shadow-sm',
        previewMode
          ? 'p-4 text-xs sm:p-5'
          : isA5
            ? 'max-w-[560px] p-5 text-[11px] sm:p-6'
            : 'max-w-[820px] p-5 text-sm sm:p-8'
      )}
    >
      {/* Header */}
      <div className="border-border flex flex-col gap-3 border-b pb-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p
            className={cn(
              'text-brand font-semibold tracking-wider uppercase',
              previewMode || isA5 ? 'text-[10px]' : 'text-xs'
            )}
          >
            {COPY.invoiceView.taxInvoiceLabel}
          </p>
          <h2
            className={cn(
              'text-foreground mt-0.5 font-bold',
              previewMode ? 'text-base' : 'text-xl'
            )}
          >
            {invoice.seller.name}
          </h2>
          <p className="text-muted-foreground">
            {invoice.seller.addressLine1}, {invoice.seller.city}, {invoice.seller.stateName} (
            {invoice.seller.stateCode}) — {invoice.seller.pincode}
          </p>
          {invoice.seller.gstin && (
            <p className="text-foreground mt-0.5 font-medium tabular-nums">
              {COPY.invoiceView.parties.gstin}: {invoice.seller.gstin}
            </p>
          )}
        </div>

        <div className="sm:text-right">
          {!previewMode && (
            <p className="text-muted-foreground mb-1.5 text-xs">
              {COPY.invoiceView.originalForRecipient}
            </p>
          )}
          <StatusBadge status={invoice.status} />
          <dl className="mt-2.5 space-y-0.5 text-xs">
            <div className="flex gap-2 sm:justify-end">
              <dt className="text-muted-foreground">{COPY.invoiceView.meta.invoiceNo}:</dt>
              <dd className="text-foreground font-semibold tabular-nums">{invoice.invoiceNo}</dd>
            </div>
            <div className="flex gap-2 sm:justify-end">
              <dt className="text-muted-foreground">{COPY.invoiceView.meta.invoiceDate}:</dt>
              <dd className="text-foreground font-medium tabular-nums">
                {formatDateIN(invoice.invoiceDate)}
              </dd>
            </div>
            <div className="flex gap-2 sm:justify-end">
              <dt className="text-muted-foreground">{COPY.invoiceView.meta.platform}:</dt>
              <dd className="text-foreground font-medium">{COPY.platforms[invoice.platform]}</dd>
            </div>
            <div className="flex gap-2 sm:justify-end">
              <dt className="text-muted-foreground">{COPY.invoiceView.meta.orderId}:</dt>
              <dd className="text-foreground font-medium tabular-nums">{invoice.orderId}</dd>
            </div>
          </dl>
        </div>
      </div>

      {/* Seller & Buyer details */}
      <div className="avoid-break border-border grid gap-4 border-b py-4 sm:grid-cols-2">
        <div className="space-y-0.5">
          <p className="text-muted-foreground text-[11px] font-semibold tracking-wide uppercase">
            {COPY.invoiceView.parties.seller}
          </p>
          <p className="text-foreground font-semibold">{invoice.seller.name}</p>
          <p className="text-muted-foreground">{invoice.seller.addressLine1}</p>
          {!previewMode && <p className="text-muted-foreground">{invoice.seller.addressLine2}</p>}
          <p className="text-muted-foreground">
            {invoice.seller.city}, {invoice.seller.stateName} ({invoice.seller.stateCode}) —{' '}
            {invoice.seller.pincode}
          </p>
          {!previewMode && (
            <p className="text-muted-foreground tabular-nums">
              {COPY.invoiceView.parties.phone}: {invoice.seller.phone}
            </p>
          )}
        </div>

        <div className="space-y-0.5">
          <p className="text-muted-foreground text-[11px] font-semibold tracking-wide uppercase">
            {COPY.invoiceView.parties.buyer}
          </p>
          <p className="text-foreground font-semibold">{invoice.buyer.name}</p>
          <p className="text-muted-foreground">{invoice.buyer.addressLine1}</p>
          {!previewMode && <p className="text-muted-foreground">{invoice.buyer.addressLine2}</p>}
          <p className="text-muted-foreground">
            {invoice.buyer.city}, {invoice.buyer.stateName} ({invoice.buyer.stateCode}) —{' '}
            {invoice.buyer.pincode}
          </p>
          <p className="text-muted-foreground">
            {invoice.buyer.gstin
              ? `${COPY.invoiceView.parties.gstin}: ${invoice.buyer.gstin}`
              : COPY.invoiceView.parties.unregistered}
          </p>
          <p className="text-foreground text-xs font-medium">
            {COPY.invoiceView.meta.placeOfSupply}: {invoice.placeOfSupplyState} (
            {invoice.placeOfSupplyCode})
          </p>
        </div>
      </div>

      {/* Items table */}
      <div className="avoid-break overflow-x-auto py-4">
        <table className="w-full min-w-[520px] border-collapse">
          <thead>
            <tr className="border-border bg-muted/60 text-muted-foreground border-y text-left text-[11px] font-semibold tracking-wide uppercase">
              <th className="px-2.5 py-2">{COPY.invoiceView.table.item}</th>
              <th className="px-2 py-2">{COPY.invoiceView.table.hsn}</th>
              <th className="px-2 py-2 text-right">{COPY.invoiceView.table.qty}</th>
              <th className="px-2 py-2 text-right">{COPY.invoiceView.table.rate}</th>
              <th className="px-2 py-2 text-right">{COPY.invoiceView.table.taxable}</th>
              {totals.isSameState ? (
                <>
                  <th className="px-2 py-2 text-right">{COPY.invoiceView.table.cgst}</th>
                  <th className="px-2 py-2 text-right">{COPY.invoiceView.table.sgst}</th>
                </>
              ) : (
                <th className="px-2 py-2 text-right">{COPY.invoiceView.table.igst}</th>
              )}
              <th className="px-2.5 py-2 text-right">{COPY.invoiceView.table.total}</th>
            </tr>
          </thead>
          <tbody className="divide-border divide-y">
            {totals.lines.map((line) => (
              <tr key={line.id}>
                <td className="px-2.5 py-2.5 align-top">
                  <p className="text-foreground font-medium">{line.name}</p>
                  <p className="text-muted-foreground text-[11px]">{line.variant}</p>
                </td>
                <td className="text-muted-foreground px-2 py-2.5 align-top tabular-nums">
                  {line.hsn}
                </td>
                <td className="px-2 py-2.5 text-right align-top tabular-nums">{line.quantity}</td>
                <td className="px-2 py-2.5 text-right align-top tabular-nums">
                  {formatINR(line.unitPricePaise)}
                </td>
                <td className="px-2 py-2.5 text-right align-top font-medium tabular-nums">
                  {formatINR(line.taxablePaise)}
                </td>
                {totals.isSameState ? (
                  <>
                    <td className="px-2 py-2.5 text-right align-top tabular-nums">
                      <div>{formatINR(line.cgstPaise)}</div>
                      <div className="text-muted-foreground text-[10px]">
                        {formatTaxRatePercent(line.taxRateBps / 2)}
                      </div>
                    </td>
                    <td className="px-2 py-2.5 text-right align-top tabular-nums">
                      <div>{formatINR(line.sgstPaise)}</div>
                      <div className="text-muted-foreground text-[10px]">
                        {formatTaxRatePercent(line.taxRateBps / 2)}
                      </div>
                    </td>
                  </>
                ) : (
                  <td className="px-2 py-2.5 text-right align-top tabular-nums">
                    <div>{formatINR(line.igstPaise)}</div>
                    <div className="text-muted-foreground text-[10px]">
                      {formatTaxRatePercent(line.taxRateBps)}
                    </div>
                  </td>
                )}
                <td className="text-foreground px-2.5 py-2.5 text-right align-top font-semibold tabular-nums">
                  {formatINR(line.lineTotalPaise)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Totals and words */}
      <div className="avoid-break border-border grid gap-5 border-t pt-4 sm:grid-cols-12">
        <div className="space-y-3 sm:col-span-7">
          <div>
            <p className="text-muted-foreground text-[11px] font-semibold tracking-wide uppercase">
              {COPY.invoiceView.totals.amountInWords}
            </p>
            <p className="text-foreground mt-0.5 font-medium">
              {amountInWordsINR(totals.grandTotalPaise)}
            </p>
          </div>

          {!previewMode && (
            <div className="border-border bg-muted/40 rounded-md border p-3 text-xs">
              <p className="text-foreground mb-1.5 font-semibold">
                {COPY.invoiceView.bank.heading}
              </p>
              <dl className="grid grid-cols-1 gap-1 sm:grid-cols-2">
                <div>
                  <dt className="text-muted-foreground inline">
                    {COPY.invoiceView.bank.bankName}:{' '}
                  </dt>
                  <dd className="inline font-medium">{bank.bankName}</dd>
                </div>
                <div>
                  <dt className="text-muted-foreground inline">{COPY.invoiceView.bank.ifsc}: </dt>
                  <dd className="inline font-medium tabular-nums">{bank.ifsc}</dd>
                </div>
                <div>
                  <dt className="text-muted-foreground inline">
                    {COPY.invoiceView.bank.accountNumber}:{' '}
                  </dt>
                  <dd className="inline font-medium tabular-nums">{bank.accountNumber}</dd>
                </div>
                {bank.upiId && (
                  <div>
                    <dt className="text-muted-foreground inline">{COPY.invoiceView.bank.upi}: </dt>
                    <dd className="inline font-medium">{bank.upiId}</dd>
                  </div>
                )}
              </dl>
            </div>
          )}
        </div>

        <div className="space-y-1.5 tabular-nums sm:col-span-5">
          <div className="flex justify-between">
            <span className="text-muted-foreground">{COPY.invoiceView.totals.taxableSubtotal}</span>
            <span>{formatINR(totals.taxablePaise)}</span>
          </div>
          {totals.isSameState ? (
            <>
              <div className="flex justify-between">
                <span className="text-muted-foreground">{COPY.invoiceView.totals.cgst}</span>
                <span>{formatINR(totals.cgstPaise)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">{COPY.invoiceView.totals.sgst}</span>
                <span>{formatINR(totals.sgstPaise)}</span>
              </div>
            </>
          ) : (
            <div className="flex justify-between">
              <span className="text-muted-foreground">{COPY.invoiceView.totals.igst}</span>
              <span>{formatINR(totals.igstPaise)}</span>
            </div>
          )}
          <div className="flex justify-between">
            <span className="text-muted-foreground">{COPY.invoiceView.totals.roundOff}</span>
            <span>{formatSignedINR(totals.roundOffPaise)}</span>
          </div>
          <div className="border-border text-foreground flex justify-between border-t pt-2 text-base font-bold">
            <span>{COPY.invoiceView.totals.grandTotal}</span>
            <span>{formatINR(totals.grandTotalPaise)}</span>
          </div>
          {!previewMode && (
            <div className="border-border space-y-1 border-t border-dashed pt-2 text-xs">
              <div className="text-muted-foreground flex justify-between">
                <span>{COPY.invoiceView.totals.amountPaid}</span>
                <span>{formatINR(invoice.paidPaise)}</span>
              </div>
              <div className="text-foreground flex justify-between font-semibold">
                <span>{COPY.invoiceView.totals.balanceDue}</span>
                <span>{formatINR(balanceDuePaise)}</span>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Signature */}
      {!previewMode && (
        <div className="avoid-break border-border mt-6 flex flex-col justify-between gap-4 border-t pt-4 sm:flex-row sm:items-end">
          <p className="text-muted-foreground max-w-sm text-[11px]">
            {COPY.invoiceView.sampleRateNote}
          </p>
          <div className="text-left sm:text-right">
            <p className="text-foreground text-xs font-medium">
              {COPY.invoiceView.signature.forPrefix} {signatoryLabel}
            </p>
            <div className="border-border-strong my-5 h-px w-40 border-b border-dashed sm:ml-auto" />
            <p className="text-muted-foreground text-xs">
              {COPY.invoiceView.signature.authorisedSignatory}
            </p>
          </div>
        </div>
      )}
    </article>
  );
}
