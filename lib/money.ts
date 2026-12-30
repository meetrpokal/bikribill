import type { CalculatedInvoiceLine, CalculatedInvoiceTotals, InvoiceLineInput } from '@/lib/types';

function assertSafeInteger(value: number, label: string): void {
  if (!Number.isInteger(value) || !Number.isSafeInteger(value)) {
    throw new Error(`${label} must be a safe integer (got ${value})`);
  }
}

/**
 * Exact integer division rounding half away from zero.
 * Uses BigInt so large values never lose precision to floating-point math.
 */
function roundHalfAwayFromZero(numerator: bigint, denominator: bigint): bigint {
  if (denominator === 0n) {
    throw new Error('Division by zero');
  }
  const negative = numerator < 0n !== denominator < 0n;
  const absNum = numerator < 0n ? -numerator : numerator;
  const absDen = denominator < 0n ? -denominator : denominator;
  const quotient = absNum / absDen;
  const remainder = absNum % absDen;
  const rounded = remainder * 2n >= absDen ? quotient + 1n : quotient;
  return negative ? -rounded : rounded;
}

/**
 * Groups an integer digit string using the Indian numbering system (last 3 digits, then pairs).
 * Example: "125000" -> "1,25,000"
 */
function formatIndianIntegerPart(digits: string): string {
  if (digits.length <= 3) return digits;
  const lastThree = digits.slice(-3);
  const rest = digits.slice(0, -3);
  const groupedRest = rest.replace(/\B(?=(\d{2})+(?!\d))/g, ',');
  return `${groupedRest},${lastThree}`;
}

/**
 * Formats integer paise in Indian rupee format, e.g. 12500000 -> "₹1,25,000.00".
 * Negative values are formatted with a leading minus sign, e.g. -46 -> "-₹0.46".
 */
export function formatINR(paise: number): string {
  assertSafeInteger(paise, 'paise');
  const negative = paise < 0;
  const abs = BigInt(negative ? -paise : paise);
  const rupees = abs / 100n;
  const remPaise = abs % 100n;
  const rupeeText = formatIndianIntegerPart(rupees.toString());
  const paiseText = remPaise.toString().padStart(2, '0');
  return `${negative ? '-' : ''}₹${rupeeText}.${paiseText}`;
}

/**
 * Formats integer paise as a signed adjustment string for round-off lines.
 * Example: -46 -> "-₹0.46", 25 -> "+₹0.25", 0 -> "₹0.00".
 */
export function formatSignedINR(paise: number): string {
  assertSafeInteger(paise, 'paise');
  if (paise > 0) {
    return `+${formatINR(paise)}`;
  }
  return formatINR(paise);
}

/**
 * Short display label strictly for chart axes (never used in accounting tables or bills).
 * Example: 12500000 paise (₹1,25,000) -> "₹1.25L", 4500000 paise (₹45,000) -> "₹45k".
 */
export function formatINRShort(paise: number): string {
  assertSafeInteger(paise, 'paise');
  const abs = Math.abs(paise);
  const sign = paise < 0 ? '-' : '';
  if (abs >= 10_000_000_00) {
    const tenths = roundHalfAwayFromZero(BigInt(abs) * 10n, 1_000_000_000n);
    const whole = tenths / 10n;
    const dec = tenths % 10n;
    return `${sign}₹${whole.toString()}${dec === 0n ? '' : `.${dec.toString()}`}Cr`;
  }
  if (abs >= 10_000_000) {
    const tenths = roundHalfAwayFromZero(BigInt(abs) * 10n, 10_000_000n);
    const whole = tenths / 10n;
    const dec = tenths % 10n;
    return `${sign}₹${whole.toString()}${dec === 0n ? '' : `.${dec.toString()}`}L`;
  }
  if (abs >= 100_000) {
    const wholeK = roundHalfAwayFromZero(BigInt(abs), 100_000n);
    return `${sign}₹${wholeK.toString()}k`;
  }
  return formatINR(paise);
}

/**
 * Formats basis points as a clean percent string, e.g. 1800 -> "18%", 900 -> "9%", 250 -> "2.5%".
 */
export function formatTaxRatePercent(taxRateBps: number): string {
  assertSafeInteger(taxRateBps, 'taxRateBps');
  const whole = Math.floor(taxRateBps / 100);
  const rem = Math.abs(taxRateBps % 100);
  if (rem === 0) return `${whole}%`;
  const dec = rem.toString().padStart(2, '0').replace(/0+$/, '');
  return `${whole}.${dec}%`;
}

export interface TaxLineResult {
  taxablePaise: number;
  cgstPaise: number;
  sgstPaise: number;
  igstPaise: number;
  taxTotalPaise: number;
  lineTotalPaise: number;
}

/**
 * Calculates GST for a single tax-exclusive line using integer paise and basis points.
 * - Same state (intra-state): splits tax into equal CGST + SGST.
 * - Different state (inter-state): applies IGST.
 * Never uses floating-point arithmetic.
 */
export function calculateTaxLine(params: {
  quantity: number;
  unitPricePaise: number;
  taxRateBps: number;
  isSameState: boolean;
}): TaxLineResult {
  assertSafeInteger(params.quantity, 'quantity');
  assertSafeInteger(params.unitPricePaise, 'unitPricePaise');
  assertSafeInteger(params.taxRateBps, 'taxRateBps');
  if (params.quantity < 0) throw new Error('quantity cannot be negative');
  if (params.unitPricePaise < 0) throw new Error('unitPricePaise cannot be negative');
  if (params.taxRateBps < 0) throw new Error('taxRateBps cannot be negative');

  const taxableBig = BigInt(params.quantity) * BigInt(params.unitPricePaise);
  const rateBig = BigInt(params.taxRateBps);

  let cgstBig = 0n;
  let sgstBig = 0n;
  let igstBig = 0n;

  if (params.isSameState) {
    // Symmetric split: each half is rounded at half the rate (denominator 20000 bps).
    cgstBig = roundHalfAwayFromZero(taxableBig * rateBig, 20000n);
    sgstBig = cgstBig;
  } else {
    igstBig = roundHalfAwayFromZero(taxableBig * rateBig, 10000n);
  }

  const taxTotalBig = cgstBig + sgstBig + igstBig;
  const lineTotalBig = taxableBig + taxTotalBig;

  return {
    taxablePaise: Number(taxableBig),
    cgstPaise: Number(cgstBig),
    sgstPaise: Number(sgstBig),
    igstPaise: Number(igstBig),
    taxTotalPaise: Number(taxTotalBig),
    lineTotalPaise: Number(lineTotalBig),
  };
}

/**
 * Rounds an invoice total in paise to the nearest whole rupee (100 paise), half away from zero.
 * Example: 271046 -> { roundOffPaise: -46, grandTotalPaise: 271000 }.
 * Example: 271050 -> { roundOffPaise: 50, grandTotalPaise: 271100 }.
 */
export function calculateRoundOff(totalPaise: number): {
  roundOffPaise: number;
  grandTotalPaise: number;
} {
  assertSafeInteger(totalPaise, 'totalPaise');
  const totalBig = BigInt(totalPaise);
  const grandTotalBig = roundHalfAwayFromZero(totalBig, 100n) * 100n;
  const roundOffBig = grandTotalBig - totalBig;
  return {
    roundOffPaise: Number(roundOffBig),
    grandTotalPaise: Number(grandTotalBig),
  };
}

/**
 * Calculates line-level and invoice-level GST totals from line inputs and state comparison.
 */
export function calculateInvoiceTotals(
  items: InvoiceLineInput[],
  isSameState: boolean
): CalculatedInvoiceTotals {
  let taxablePaise = 0;
  let cgstPaise = 0;
  let sgstPaise = 0;
  let igstPaise = 0;

  const lines: CalculatedInvoiceLine[] = items.map((item) => {
    const calc = calculateTaxLine({
      quantity: item.quantity,
      unitPricePaise: item.unitPricePaise,
      taxRateBps: item.taxRateBps,
      isSameState,
    });
    taxablePaise += calc.taxablePaise;
    cgstPaise += calc.cgstPaise;
    sgstPaise += calc.sgstPaise;
    igstPaise += calc.igstPaise;
    return { ...item, ...calc };
  });

  const taxTotalPaise = cgstPaise + sgstPaise + igstPaise;
  const subtotalBeforeRoundOffPaise = taxablePaise + taxTotalPaise;
  const { roundOffPaise, grandTotalPaise } = calculateRoundOff(subtotalBeforeRoundOffPaise);

  return {
    lines,
    isSameState,
    taxablePaise,
    cgstPaise,
    sgstPaise,
    igstPaise,
    taxTotalPaise,
    subtotalBeforeRoundOffPaise,
    roundOffPaise,
    grandTotalPaise,
  };
}

const ONES = [
  '',
  'One',
  'Two',
  'Three',
  'Four',
  'Five',
  'Six',
  'Seven',
  'Eight',
  'Nine',
  'Ten',
  'Eleven',
  'Twelve',
  'Thirteen',
  'Fourteen',
  'Fifteen',
  'Sixteen',
  'Seventeen',
  'Eighteen',
  'Nineteen',
];

const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

function twoDigitsToWords(n: number): string {
  if (n === 0) return '';
  if (n < 20) return ONES[n] ?? '';
  const ten = Math.floor(n / 10);
  const one = n % 10;
  return one === 0 ? (TENS[ten] ?? '') : `${TENS[ten] ?? ''} ${ONES[one] ?? ''}`;
}

function threeDigitsToWords(n: number): string {
  const hundred = Math.floor(n / 100);
  const rest = n % 100;
  const parts: string[] = [];
  if (hundred > 0) parts.push(`${ONES[hundred] ?? ''} Hundred`);
  if (rest > 0) parts.push(twoDigitsToWords(rest));
  return parts.join(' ');
}

function integerToIndianWords(num: bigint): string {
  if (num === 0n) return 'Zero';

  const parts: string[] = [];
  const crores = num / 10_000_000n;
  const remAfterCrore = num % 10_000_000n;
  const lakhs = remAfterCrore / 100_000n;
  const remAfterLakh = remAfterCrore % 100_000n;
  const thousands = remAfterLakh / 1_000n;
  const remainder = remAfterLakh % 1_000n;

  if (crores > 0n) {
    parts.push(`${integerToIndianWords(crores)} Crore`);
  }
  if (lakhs > 0n) {
    parts.push(`${twoDigitsToWords(Number(lakhs))} Lakh`);
  }
  if (thousands > 0n) {
    parts.push(`${twoDigitsToWords(Number(thousands))} Thousand`);
  }
  if (remainder > 0n) {
    parts.push(threeDigitsToWords(Number(remainder)));
  }

  return parts.join(' ');
}

/**
 * Converts integer paise to Indian currency words.
 * Example: 271000 -> "Rupees Two Thousand Seven Hundred Ten Only".
 * Example: 12550 -> "Rupees One Hundred Twenty Five and Fifty Paise Only".
 */
export function amountInWordsINR(paise: number): string {
  assertSafeInteger(paise, 'paise');
  const negative = paise < 0;
  const abs = BigInt(negative ? -paise : paise);
  const rupees = abs / 100n;
  const remPaise = Number(abs % 100n);

  const prefix = negative ? 'Minus ' : '';
  const rupeeWords = integerToIndianWords(rupees);

  if (remPaise === 0) {
    return `${prefix}Rupees ${rupeeWords} Only`;
  }

  const paiseWords = twoDigitsToWords(remPaise);
  if (rupees === 0n) {
    return `${prefix}${paiseWords} Paise Only`;
  }
  return `${prefix}Rupees ${rupeeWords} and ${paiseWords} Paise Only`;
}

export interface DirectLineInput {
  quantityMilli: number; // quantity * 1000 (e.g. 2 => 2000, 1.5 => 1500)
  unitPricePaise: number;
  taxRateBps: number;
  priceIncludesGst: boolean;
  discountBps?: number;
  discountPaise?: number;
  isSameState: boolean;
  hasGstin: boolean;
}

export interface DirectLineResult {
  grossPaise: number;
  discountPaise: number;
  taxablePaise: number;
  cgstPaise: number;
  sgstPaise: number;
  igstPaise: number;
  taxTotalPaise: number;
  lineTotalPaise: number;
}

/**
 * Exact integer-paise calculation for Step 4 direct invoices:
 * - Business without GSTIN charges zero tax.
 * - Discount is applied before tax.
 * - Supports both GST-exclusive and GST-inclusive unit prices.
 * - Uses BigInt arithmetic (never floating-point).
 */
export function calculateDirectInvoiceLine(input: DirectLineInput): DirectLineResult {
  assertSafeInteger(input.quantityMilli, 'quantityMilli');
  assertSafeInteger(input.unitPricePaise, 'unitPricePaise');
  assertSafeInteger(input.taxRateBps, 'taxRateBps');

  const rateBps = input.hasGstin ? BigInt(input.taxRateBps) : 0n;
  const grossBig = roundHalfAwayFromZero(
    BigInt(input.quantityMilli) * BigInt(input.unitPricePaise),
    1000n
  );

  let discountBig = 0n;
  if (input.discountBps && input.discountBps > 0) {
    assertSafeInteger(input.discountBps, 'discountBps');
    discountBig = roundHalfAwayFromZero(grossBig * BigInt(input.discountBps), 10000n);
  } else if (input.discountPaise && input.discountPaise > 0) {
    assertSafeInteger(input.discountPaise, 'discountPaise');
    discountBig = BigInt(input.discountPaise);
    if (discountBig > grossBig) discountBig = grossBig;
  }

  const afterDiscount = grossBig > discountBig ? grossBig - discountBig : 0n;
  let taxableBig = afterDiscount;
  let cgstBig = 0n;
  let sgstBig = 0n;
  let igstBig = 0n;

  if (input.priceIncludesGst && rateBps > 0n) {
    taxableBig = roundHalfAwayFromZero(afterDiscount * 10000n, 10000n + rateBps);
    const totalTax = afterDiscount - taxableBig;
    if (input.isSameState) {
      cgstBig = roundHalfAwayFromZero(totalTax, 2n);
      sgstBig = totalTax - cgstBig;
    } else {
      igstBig = totalTax;
    }
  } else if (rateBps > 0n) {
    if (input.isSameState) {
      cgstBig = roundHalfAwayFromZero(taxableBig * rateBps, 20000n);
      sgstBig = cgstBig;
    } else {
      igstBig = roundHalfAwayFromZero(taxableBig * rateBps, 10000n);
    }
  }

  const taxTotalBig = cgstBig + sgstBig + igstBig;
  const lineTotalBig = taxableBig + taxTotalBig;

  return {
    grossPaise: Number(grossBig),
    discountPaise: Number(discountBig),
    taxablePaise: Number(taxableBig),
    cgstPaise: Number(cgstBig),
    sgstPaise: Number(sgstBig),
    igstPaise: Number(igstBig),
    taxTotalPaise: Number(taxTotalBig),
    lineTotalPaise: Number(lineTotalBig),
  };
}

export function getInvoiceDocumentTitle(hasGstin: boolean, taxRateBpsList: number[]): 'Tax Invoice' | 'Bill of Supply' | 'Invoice' {
  if (!hasGstin) return 'Invoice';
  if (taxRateBpsList.every((bps) => bps === 0)) return 'Bill of Supply';
  return 'Tax Invoice';
}

export function calculateDirectInvoiceTotals(
  items: DirectLineInput[]
): {
  lines: DirectLineResult[];
  discountPaise: number;
  taxablePaise: number;
  cgstPaise: number;
  sgstPaise: number;
  igstPaise: number;
  taxTotalPaise: number;
  subtotalBeforeRoundOffPaise: number;
  roundOffPaise: number;
  grandTotalPaise: number;
  documentTitle: 'Tax Invoice' | 'Bill of Supply' | 'Invoice';
} {
  const lines = items.map(calculateDirectInvoiceLine);
  const discountPaise = lines.reduce((s, l) => s + l.discountPaise, 0);
  const taxablePaise = lines.reduce((s, l) => s + l.taxablePaise, 0);
  const cgstPaise = lines.reduce((s, l) => s + l.cgstPaise, 0);
  const sgstPaise = lines.reduce((s, l) => s + l.sgstPaise, 0);
  const igstPaise = lines.reduce((s, l) => s + l.igstPaise, 0);
  const taxTotalPaise = cgstPaise + sgstPaise + igstPaise;
  const subtotalBeforeRoundOffPaise = taxablePaise + taxTotalPaise;
  const { roundOffPaise, grandTotalPaise } = calculateRoundOff(subtotalBeforeRoundOffPaise);
  const hasGstin = items[0]?.hasGstin ?? true;
  const documentTitle = getInvoiceDocumentTitle(
    hasGstin,
    items.map((i) => (i.hasGstin ? i.taxRateBps : 0))
  );

  return {
    lines,
    discountPaise,
    taxablePaise,
    cgstPaise,
    sgstPaise,
    igstPaise,
    taxTotalPaise,
    subtotalBeforeRoundOffPaise,
    roundOffPaise,
    grandTotalPaise,
    documentTitle,
  };
}
