export type Platform = 'amazon' | 'flipkart' | 'meesho' | 'website' | 'instagram' | 'whatsapp';

export type InvoiceStatus = 'paid' | 'part_paid' | 'unpaid' | 'returned';

export type PaperSize = 'a4' | 'a5' | 'thermal-4x6';

export type MenuKey =
  | 'dashboard'
  | 'orders'
  | 'invoices'
  | 'products'
  | 'stock'
  | 'customers'
  | 'suppliers'
  | 'purchases'
  | 'payments'
  | 'expenses'
  | 'returns'
  | 'imports'
  | 'statements'
  | 'gst_reports'
  | 'reports'
  | 'settings';

export interface TaxRateRecord {
  id: string;
  businessId: string;
  label: string;
  /** Rate in basis points: 1800 = 18%, 1200 = 12%, 500 = 5%. */
  rateBps: number;
  /** Inclusive ISO date (YYYY-MM-DD). */
  effectiveFrom: string;
  /** Inclusive ISO date (YYYY-MM-DD) or null when currently active. */
  effectiveTo: string | null;
}

export interface PartyDetails {
  name: string;
  addressLine1: string;
  addressLine2: string;
  city: string;
  stateName: string;
  stateCode: string;
  pincode: string;
  phone: string;
  email?: string;
  gstin: string | null;
}

export interface BankDetails {
  accountName: string;
  bankName: string;
  accountNumber: string;
  ifsc: string;
  branch: string;
  upiId?: string;
}

export interface BusinessProfile {
  id: string;
  name: string;
  ownerName: string;
  ownerEmail: string;
  ownerInitials: string;
  details: PartyDetails;
  bank: BankDetails;
  signatoryLabel: string;
}

export interface InvoiceLineInput {
  id: string;
  name: string;
  variant: string;
  hsn: string;
  quantity: number;
  unitPricePaise: number;
  taxRateId: string;
  /** Rate in basis points resolved from TaxRateRecord for the invoice date. */
  taxRateBps: number;
}

export interface CalculatedInvoiceLine extends InvoiceLineInput {
  taxablePaise: number;
  cgstPaise: number;
  sgstPaise: number;
  igstPaise: number;
  taxTotalPaise: number;
  lineTotalPaise: number;
}

export interface CalculatedInvoiceTotals {
  lines: CalculatedInvoiceLine[];
  isSameState: boolean;
  taxablePaise: number;
  cgstPaise: number;
  sgstPaise: number;
  igstPaise: number;
  taxTotalPaise: number;
  subtotalBeforeRoundOffPaise: number;
  roundOffPaise: number;
  grandTotalPaise: number;
}

export interface InvoiceRecord {
  id: string;
  businessId: string;
  invoiceNo: string;
  /** ISO date YYYY-MM-DD in Asia/Kolkata context. */
  invoiceDate: string;
  dueDate: string;
  orderId: string;
  platform: Platform;
  status: InvoiceStatus;
  placeOfSupplyState: string;
  placeOfSupplyCode: string;
  seller: PartyDetails;
  buyer: PartyDetails;
  items: InvoiceLineInput[];
  totals: CalculatedInvoiceTotals;
  paidPaise: number;
  notes?: string;
}

export interface MonthlySalesPoint {
  monthKey: string;
  label: string;
  salesPaise: number;
  invoiceCount: number;
}

export interface PlatformSalesPoint {
  platform: Platform;
  salesPaise: number;
  orderCount: number;
}

export interface DashboardSummary {
  salesThisMonthPaise: number;
  salesLastMonthPaise: number;
  toReceivePaise: number;
  toReceiveCount: number;
  toPayPaise: number;
  toPayCount: number;
  lowStockCount: number;
}
