import { isDateInRange } from '@/lib/date';
import { calculateInvoiceTotals } from '@/lib/money';
import type {
  BusinessProfile,
  DashboardSummary,
  InvoiceLineInput,
  InvoiceRecord,
  InvoiceStatus,
  MonthlySalesPoint,
  PartyDetails,
  Platform,
  PlatformSalesPoint,
  TaxRateRecord,
} from '@/lib/types';

/**
 * Single source of truth for ALL sample data during the preview phase.
 * Every record belongs to SAMPLE_BUSINESS_ID to mirror future multi-tenant DB rules.
 */
export const SAMPLE_BUSINESS_ID = 'biz_sample_kaveri_home';

export const SAMPLE_BUSINESS: BusinessProfile = {
  id: SAMPLE_BUSINESS_ID,
  name: 'Kaveri Homeware Co.',
  ownerName: 'Ramesh Patel',
  ownerEmail: 'billing@kaverihomeware.example',
  ownerInitials: 'RP',
  details: {
    name: 'Kaveri Homeware Co.',
    addressLine1: 'Plot 14, GIDC Phase 2, Naroda',
    addressLine2: 'Near Ring Road Circle',
    city: 'Ahmedabad',
    stateName: 'Gujarat',
    stateCode: '24',
    pincode: '382330',
    phone: '+91 98250 11223',
    email: 'billing@kaverihomeware.example',
    gstin: '24AABCK1234F1Z5',
  },
  bank: {
    accountName: 'Kaveri Homeware Co.',
    bankName: 'State Bank of India',
    accountNumber: '00001234567890',
    ifsc: 'SBIN0001234',
    branch: 'Naroda Industrial Estate, Ahmedabad',
    upiId: 'kaverihome@sbi',
  },
  signatoryLabel: 'Kaveri Homeware Co.',
};

/**
 * Sample GST rate table with explicit effective dates (never hardcoded inside calculation logic).
 * Production rates will be loaded from PostgreSQL.
 */
export const SAMPLE_GST_RATES: TaxRateRecord[] = [
  {
    id: 'tax_sample_18',
    businessId: SAMPLE_BUSINESS_ID,
    label: 'Sample GST 18%',
    rateBps: 1800,
    effectiveFrom: '2017-07-01',
    effectiveTo: null,
  },
  {
    id: 'tax_sample_12',
    businessId: SAMPLE_BUSINESS_ID,
    label: 'Sample GST 12%',
    rateBps: 1200,
    effectiveFrom: '2017-07-01',
    effectiveTo: null,
  },
  {
    id: 'tax_sample_5',
    businessId: SAMPLE_BUSINESS_ID,
    label: 'Sample GST 5%',
    rateBps: 500,
    effectiveFrom: '2017-07-01',
    effectiveTo: null,
  },
];

export function getSampleTaxRate(rateId: string, invoiceDate: string): TaxRateRecord {
  const match = SAMPLE_GST_RATES.find(
    (rate) =>
      rate.businessId === SAMPLE_BUSINESS_ID &&
      rate.id === rateId &&
      isDateInRange(invoiceDate, rate.effectiveFrom, rate.effectiveTo)
  );
  if (!match) {
    throw new Error(`Sample tax rate not found for ${rateId} on ${invoiceDate}`);
  }
  return match;
}

interface RawLineDraft {
  id: string;
  name: string;
  variant: string;
  hsn: string;
  quantity: number;
  unitPricePaise: number;
  taxRateId: string;
}

interface RawInvoiceDraft {
  id: string;
  invoiceNo: string;
  invoiceDate: string;
  dueDate: string;
  orderId: string;
  platform: Platform;
  status: InvoiceStatus;
  buyer: PartyDetails;
  items: RawLineDraft[];
  partialPaidPaise?: number;
  notes?: string;
}

function buildSampleInvoice(draft: RawInvoiceDraft): InvoiceRecord {
  const seller = SAMPLE_BUSINESS.details;
  const isSameState = seller.stateCode === draft.buyer.stateCode;

  const resolvedItems: InvoiceLineInput[] = draft.items.map((item) => {
    const rate = getSampleTaxRate(item.taxRateId, draft.invoiceDate);
    return {
      ...item,
      taxRateBps: rate.rateBps,
    };
  });

  const totals = calculateInvoiceTotals(resolvedItems, isSameState);

  let paidPaise = 0;
  if (draft.status === 'paid') {
    paidPaise = totals.grandTotalPaise;
  } else if (draft.status === 'part_paid') {
    paidPaise = draft.partialPaidPaise ?? Math.floor(totals.grandTotalPaise / 2);
  } else if (draft.status === 'returned') {
    paidPaise = 0;
  }

  return {
    id: draft.id,
    businessId: SAMPLE_BUSINESS_ID,
    invoiceNo: draft.invoiceNo,
    invoiceDate: draft.invoiceDate,
    dueDate: draft.dueDate,
    orderId: draft.orderId,
    platform: draft.platform,
    status: draft.status,
    placeOfSupplyState: draft.buyer.stateName,
    placeOfSupplyCode: draft.buyer.stateCode,
    seller,
    buyer: draft.buyer,
    items: resolvedItems,
    totals,
    paidPaise,
    notes: draft.notes,
  };
}

const RAW_SAMPLE_INVOICES: RawInvoiceDraft[] = [
  {
    id: 'inv-bb-0101',
    invoiceNo: 'BB/26-27/0101',
    invoiceDate: '2026-12-28',
    dueDate: '2027-01-04',
    orderId: 'AMZ-402-8841209',
    platform: 'amazon',
    status: 'paid',
    buyer: {
      name: 'Priya Deshmukh',
      addressLine1: 'Flat 302, Baner Residency',
      addressLine2: 'Baner Main Road',
      city: 'Pune',
      stateName: 'Maharashtra',
      stateCode: '27',
      pincode: '411045',
      phone: '+91 98220 44556',
      gstin: null,
    },
    items: [
      {
        id: 'line-1',
        name: 'Steel Tumbler 750 ml',
        variant: 'Black',
        hsn: '7323',
        quantity: 2,
        unitPricePaise: 49900,
        taxRateId: 'tax_sample_18',
      },
      {
        id: 'line-2',
        name: 'Non-stick Kadai 24 cm',
        variant: 'Standard',
        hsn: '7615',
        quantity: 1,
        unitPricePaise: 129900,
        taxRateId: 'tax_sample_18',
      },
    ],
    notes: 'Packed with care. Handle lid glass gently.',
  },
  {
    id: 'inv-bb-0102',
    invoiceNo: 'BB/26-27/0102',
    invoiceDate: '2026-12-27',
    dueDate: '2027-01-03',
    orderId: 'FLK-OD32991042',
    platform: 'flipkart',
    status: 'paid',
    buyer: {
      name: 'Neha Shah',
      addressLine1: '12 Shivalik Bungalows',
      addressLine2: 'Satellite Road',
      city: 'Ahmedabad',
      stateName: 'Gujarat',
      stateCode: '24',
      pincode: '380015',
      phone: '+91 98981 33412',
      gstin: '24ABCDE5678G1Z2',
    },
    items: [
      {
        id: 'line-3',
        name: 'Insulated Lunch Box 3-Tier',
        variant: 'Navy Blue',
        hsn: '7323',
        quantity: 2,
        unitPricePaise: 74900,
        taxRateId: 'tax_sample_18',
      },
    ],
  },
  {
    id: 'inv-bb-0103',
    invoiceNo: 'BB/26-27/0103',
    invoiceDate: '2026-12-26',
    dueDate: '2027-01-02',
    orderId: 'MSH-774102938',
    platform: 'meesho',
    status: 'unpaid',
    buyer: {
      name: 'Kavita Verma',
      addressLine1: '45 Civil Lines',
      addressLine2: 'Near Station Chowk',
      city: 'Jaipur',
      stateName: 'Rajasthan',
      stateCode: '08',
      pincode: '302006',
      phone: '+91 94140 77210',
      gstin: null,
    },
    items: [
      {
        id: 'line-4',
        name: 'Steel Water Bottle 1 L',
        variant: 'Matte Olive',
        hsn: '7323',
        quantity: 3,
        unitPricePaise: 39900,
        taxRateId: 'tax_sample_18',
      },
    ],
  },
  {
    id: 'inv-bb-0104',
    invoiceNo: 'BB/26-27/0104',
    invoiceDate: '2026-12-24',
    dueDate: '2026-12-31',
    orderId: 'WEB-1048',
    platform: 'website',
    status: 'part_paid',
    partialPaidPaise: 250000,
    buyer: {
      name: 'Anand Kitchen Store',
      addressLine1: 'Shop 8, Market Yard',
      addressLine2: 'Station Road',
      city: 'Surat',
      stateName: 'Gujarat',
      stateCode: '24',
      pincode: '395003',
      phone: '+91 98241 66789',
      gstin: '24AAKFA2233B1Z9',
    },
    items: [
      {
        id: 'line-5',
        name: 'Steel Tumbler 750 ml',
        variant: 'Brushed Silver',
        hsn: '7323',
        quantity: 6,
        unitPricePaise: 46000,
        taxRateId: 'tax_sample_18',
      },
      {
        id: 'line-6',
        name: 'Airtight Spice Jar Set (6 pcs)',
        variant: 'Clear Lid',
        hsn: '3924',
        quantity: 2,
        unitPricePaise: 54900,
        taxRateId: 'tax_sample_18',
      },
    ],
  },
  {
    id: 'inv-bb-0105',
    invoiceNo: 'BB/26-27/0105',
    invoiceDate: '2026-12-22',
    dueDate: '2026-12-29',
    orderId: 'IG-2026-9914',
    platform: 'instagram',
    status: 'paid',
    buyer: {
      name: 'Meera Nair',
      addressLine1: '21 Indiranagar 100 ft Rd',
      addressLine2: 'Near Metro Gate 2',
      city: 'Bengaluru',
      stateName: 'Karnataka',
      stateCode: '29',
      pincode: '560038',
      phone: '+91 99001 55432',
      gstin: null,
    },
    items: [
      {
        id: 'line-7',
        name: 'Sipper Tumbler 900 ml',
        variant: 'Sage Green',
        hsn: '7323',
        quantity: 2,
        unitPricePaise: 62500,
        taxRateId: 'tax_sample_18',
      },
    ],
  },
  {
    id: 'inv-bb-0106',
    invoiceNo: 'BB/26-27/0106',
    invoiceDate: '2026-12-21',
    dueDate: '2026-12-28',
    orderId: 'WA-8841',
    platform: 'whatsapp',
    status: 'part_paid',
    partialPaidPaise: 100000,
    buyer: {
      name: 'Sonal Mehta',
      addressLine1: 'B-401, Alkapuri Heights',
      addressLine2: 'RC Dutt Road',
      city: 'Vadodara',
      stateName: 'Gujarat',
      stateCode: '24',
      pincode: '390007',
      phone: '+91 98791 22901',
      gstin: null,
    },
    items: [
      {
        id: 'line-8',
        name: 'Non-stick Fry Pan 22 cm',
        variant: 'Red Handle',
        hsn: '7615',
        quantity: 1,
        unitPricePaise: 89900,
        taxRateId: 'tax_sample_18',
      },
      {
        id: 'line-9',
        name: 'Silicone Spatula Set (3 pcs)',
        variant: 'Charcoal',
        hsn: '3924',
        quantity: 2,
        unitPricePaise: 34900,
        taxRateId: 'tax_sample_18',
      },
    ],
  },
  {
    id: 'inv-bb-0107',
    invoiceNo: 'BB/26-27/0107',
    invoiceDate: '2026-12-19',
    dueDate: '2026-12-26',
    orderId: 'AMZ-402-7712301',
    platform: 'amazon',
    status: 'returned',
    buyer: {
      name: 'Rohit Malhotra',
      addressLine1: '77 Sector 18',
      addressLine2: 'Near Main Market',
      city: 'Noida',
      stateName: 'Uttar Pradesh',
      stateCode: '09',
      pincode: '201301',
      phone: '+91 98112 90876',
      gstin: null,
    },
    items: [
      {
        id: 'line-10',
        name: 'Kids Leakproof Tiffin',
        variant: 'Sky Blue',
        hsn: '3924',
        quantity: 1,
        unitPricePaise: 54900,
        taxRateId: 'tax_sample_18',
      },
    ],
  },
  {
    id: 'inv-bb-0108',
    invoiceNo: 'BB/26-27/0108',
    invoiceDate: '2026-12-17',
    dueDate: '2026-12-24',
    orderId: 'FLK-OD32980115',
    platform: 'flipkart',
    status: 'paid',
    buyer: {
      name: 'Deepak Joshi',
      addressLine1: '19 Vijay Nagar',
      addressLine2: 'AB Road',
      city: 'Indore',
      stateName: 'Madhya Pradesh',
      stateCode: '23',
      pincode: '452010',
      phone: '+91 98260 33114',
      gstin: null,
    },
    items: [
      {
        id: 'line-11',
        name: 'Steel Tiffin Carrier 4-Tier',
        variant: 'Mirror Finish',
        hsn: '7323',
        quantity: 2,
        unitPricePaise: 69900,
        taxRateId: 'tax_sample_18',
      },
    ],
  },
  {
    id: 'inv-bb-0109',
    invoiceNo: 'BB/26-27/0109',
    invoiceDate: '2026-12-15',
    dueDate: '2026-12-22',
    orderId: 'MSH-773990214',
    platform: 'meesho',
    status: 'unpaid',
    buyer: {
      name: 'Pooja Reddy',
      addressLine1: 'Plot 88, Jubilee Enclave',
      addressLine2: 'Hitech City',
      city: 'Hyderabad',
      stateName: 'Telangana',
      stateCode: '36',
      pincode: '500081',
      phone: '+91 98490 66120',
      gstin: null,
    },
    items: [
      {
        id: 'line-12',
        name: 'Glass Storage Container Set',
        variant: '750 ml (4 pcs)',
        hsn: '7013',
        quantity: 2,
        unitPricePaise: 84900,
        taxRateId: 'tax_sample_18',
      },
    ],
  },
  {
    id: 'inv-bb-0110',
    invoiceNo: 'BB/26-27/0110',
    invoiceDate: '2026-12-13',
    dueDate: '2026-12-20',
    orderId: 'WEB-1039',
    platform: 'website',
    status: 'paid',
    buyer: {
      name: 'Ritu Kulkarni',
      addressLine1: '904 Sea Breeze Apt',
      addressLine2: 'Versova Link Road',
      city: 'Mumbai',
      stateName: 'Maharashtra',
      stateCode: '27',
      pincode: '400053',
      phone: '+91 98201 77889',
      gstin: null,
    },
    items: [
      {
        id: 'line-13',
        name: 'Copper Water Bottle 1 L',
        variant: 'Hammered',
        hsn: '7418',
        quantity: 2,
        unitPricePaise: 79900,
        taxRateId: 'tax_sample_12',
      },
      {
        id: 'line-14',
        name: 'Steel Tumbler 750 ml',
        variant: 'Black',
        hsn: '7323',
        quantity: 1,
        unitPricePaise: 49900,
        taxRateId: 'tax_sample_18',
      },
    ],
  },
  {
    id: 'inv-bb-0111',
    invoiceNo: 'BB/26-27/0111',
    invoiceDate: '2026-12-11',
    dueDate: '2026-12-18',
    orderId: 'AMZ-402-6690122',
    platform: 'amazon',
    status: 'unpaid',
    buyer: {
      name: 'Harish Bhatia',
      addressLine1: '24 Rajouri Garden',
      addressLine2: 'Main Ring Road',
      city: 'New Delhi',
      stateName: 'Delhi',
      stateCode: '07',
      pincode: '110027',
      phone: '+91 98100 44321',
      gstin: '07AADCB1122K1Z4',
    },
    items: [
      {
        id: 'line-15',
        name: 'Non-stick Kadai 24 cm',
        variant: 'Standard',
        hsn: '7615',
        quantity: 2,
        unitPricePaise: 129900,
        taxRateId: 'tax_sample_18',
      },
    ],
  },
  {
    id: 'inv-bb-0112',
    invoiceNo: 'BB/26-27/0112',
    invoiceDate: '2026-12-09',
    dueDate: '2026-12-16',
    orderId: 'WA-8790',
    platform: 'whatsapp',
    status: 'paid',
    buyer: {
      name: 'Patel Home Mart',
      addressLine1: '3 Gondal Road',
      addressLine2: 'Opposite Bus Stand',
      city: 'Rajkot',
      stateName: 'Gujarat',
      stateCode: '24',
      pincode: '360002',
      phone: '+91 98252 88990',
      gstin: '24AABFP9988C1Z7',
    },
    items: [
      {
        id: 'line-16',
        name: 'Steel Oil Dispenser 1 L',
        variant: 'Silver',
        hsn: '7323',
        quantity: 4,
        unitPricePaise: 32500,
        taxRateId: 'tax_sample_18',
      },
      {
        id: 'line-17',
        name: 'Lunch Bag Insulated',
        variant: 'Grey',
        hsn: '4202',
        quantity: 3,
        unitPricePaise: 29900,
        taxRateId: 'tax_sample_12',
      },
    ],
  },
];

export const SAMPLE_INVOICES: InvoiceRecord[] = RAW_SAMPLE_INVOICES.map(buildSampleInvoice);

/** The featured Gujarat -> Maharashtra invoice used on the home page preview and invoice view. */
export const FEATURED_SAMPLE_INVOICE: InvoiceRecord = SAMPLE_INVOICES[0]!;

export function getSampleInvoiceById(id: string): InvoiceRecord | undefined {
  return SAMPLE_INVOICES.find((invoice) => invoice.id === id);
}

/** Last 6 months sales series (integer paise). */
export const SAMPLE_MONTHLY_SALES: MonthlySalesPoint[] = [
  { monthKey: '2026-07', label: 'Jul', salesPaise: 9_850_000, invoiceCount: 41 },
  { monthKey: '2026-08', label: 'Aug', salesPaise: 11_240_000, invoiceCount: 48 },
  { monthKey: '2026-09', label: 'Sep', salesPaise: 12_890_000, invoiceCount: 54 },
  { monthKey: '2026-10', label: 'Oct', salesPaise: 18_420_000, invoiceCount: 79 },
  { monthKey: '2026-11', label: 'Nov', salesPaise: 15_610_000, invoiceCount: 66 },
  { monthKey: '2026-12', label: 'Dec', salesPaise: 16_845_000, invoiceCount: 71 },
];

/** Sales by platform this month (integer paise, sums to Dec sales 16_845_000). */
export const SAMPLE_PLATFORM_SALES: PlatformSalesPoint[] = [
  { platform: 'amazon', salesPaise: 5_420_000, orderCount: 22 },
  { platform: 'flipkart', salesPaise: 3_890_000, orderCount: 16 },
  { platform: 'meesho', salesPaise: 2_915_000, orderCount: 14 },
  { platform: 'website', salesPaise: 2_140_000, orderCount: 8 },
  { platform: 'instagram', salesPaise: 1_430_000, orderCount: 6 },
  { platform: 'whatsapp', salesPaise: 1_050_000, orderCount: 5 },
];

/** Compute unpaid/part-paid receivable directly from sample invoices in integer paise. */
const sampleToReceivePaise = SAMPLE_INVOICES.filter(
  (inv) => inv.status === 'unpaid' || inv.status === 'part_paid'
).reduce((sum, inv) => sum + (inv.totals.grandTotalPaise - inv.paidPaise), 0);

const sampleToReceiveCount = SAMPLE_INVOICES.filter(
  (inv) => inv.status === 'unpaid' || inv.status === 'part_paid'
).length;

export const SAMPLE_DASHBOARD_SUMMARY: DashboardSummary = {
  salesThisMonthPaise: 16_845_000,
  salesLastMonthPaise: 15_610_000,
  toReceivePaise: sampleToReceivePaise,
  toReceiveCount: sampleToReceiveCount,
  toPayPaise: 3_425_000,
  toPayCount: 3,
  lowStockCount: 7,
};
