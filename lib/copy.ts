import type { InvoiceStatus, MenuKey, PaperSize, Platform } from '@/lib/types';

/**
 * All user-facing interface text lives in this file so Hindi and Gujarati can be added later.
 */
export const COPY = {
  brand: {
    name: 'BikriBill',
    tagline: 'Simple GST billing and stock for online sellers in India',
    sampleDataBadge: 'Sample data',
    comingSoon: 'Coming soon',
  },

  common: {
    view: 'View',
    print: 'Print',
    back: 'Back',
    backToInvoices: 'Back to invoices',
    backToDashboard: 'Go to dashboard',
    backToHome: 'Go to home page',
    resetFilters: 'Clear filters',
    search: 'Search',
    all: 'All',
    retry: 'Try again',
    loading: 'Loading...',
    sampleNote: 'Sample values shown for preview only. Real records will come from your account.',
  },

  platforms: {
    amazon: 'Amazon',
    flipkart: 'Flipkart',
    meesho: 'Meesho',
    website: 'Website',
    instagram: 'Instagram',
    whatsapp: 'WhatsApp',
  } satisfies Record<Platform, string>,

  statuses: {
    paid: 'Paid',
    part_paid: 'Part paid',
    unpaid: 'Unpaid',
    returned: 'Returned',
  } satisfies Record<InvoiceStatus, string>,

  paperSizes: {
    a4: { label: 'A4', hint: '210 × 297 mm' },
    a5: { label: 'A5', hint: '148 × 210 mm' },
    'thermal-4x6': { label: '4×6 thermal', hint: '101.6 × 152.4 mm' },
  } satisfies Record<PaperSize, { label: string; hint: string }>,

  nav: {
    dashboard: 'Dashboard',
    orders: 'Orders',
    invoices: 'Invoices',
    products: 'Products',
    stock: 'Stock',
    customers: 'Customers',
    suppliers: 'Suppliers',
    purchases: 'Purchases',
    payments: 'Payments',
    expenses: 'Expenses',
    returns: 'Returns',
    reports: 'Reports',
    settings: 'Settings',
  } satisfies Record<MenuKey, string>,

  home: {
    header: {
      features: 'Features',
      howItWorks: 'How it works',
      login: 'Login',
      startBilling: 'Start billing',
      loginModalTitle: 'Account login is coming soon',
      loginModalDescription:
        'This preview shows sample screens before login and database setup. You can open the dashboard right away to see how BikriBill works.',
      openSampleDashboard: 'Open sample dashboard',
      close: 'Close',
    },
    hero: {
      heading: 'Make GST bills for every online order',
      subheading:
        'Create invoices, track stock and see who still has to pay you, all in one place.',
      primaryCta: 'Start billing',
      secondaryCta: 'See how it works',
      previewLabel: 'Sample invoice preview (live HTML)',
      previewNote: 'Inter-state sale: Gujarat to Maharashtra with 18% sample GST rate.',
    },
    features: {
      heading: 'Built for everyday online selling',
      subheading:
        'Made for sellers of kitchenware, tumblers, bottles, lunch boxes and home items who want clear records without accounting jargon.',
      items: [
        {
          id: 'gst-invoices',
          title: 'GST invoices',
          description:
            'Automatic CGST + SGST for same-state orders and IGST for other states, with HSN codes, round-off and printable layouts.',
        },
        {
          id: 'stock-variants',
          title: 'Stock by colour and size',
          description:
            'Track steel tumblers in black or steel, 500 ml or 750 ml bottles, and lunch box sets without mixing up counts.',
        },
        {
          id: 'multi-platform',
          title: 'Orders from every platform',
          description:
            'Keep Amazon, Flipkart, Meesho, website, Instagram and WhatsApp orders together with each order ID linked to its bill.',
        },
        {
          id: 'returns',
          title: 'Returns',
          description:
            'Record returned parcels cleanly so your stock count and pending payment totals stay honest.',
        },
        {
          id: 'payments',
          title: 'Payments',
          description:
            'See paid, part-paid and unpaid bills at a glance so you always know who still has to pay you.',
        },
        {
          id: 'reports',
          title: 'Reports',
          description:
            'Plain-language monthly sales, tax summaries and platform totals ready when you share numbers with your CA.',
        },
      ],
    },
    howItWorks: {
      heading: 'How it works',
      subheading: 'Three simple steps from product shelf to paid invoice.',
      steps: [
        {
          number: '01',
          title: 'Add products',
          description:
            'Enter item names, colours, sizes, HSN codes and your opening stock count once.',
        },
        {
          number: '02',
          title: 'Create a bill',
          description:
            'Pick the customer, platform and order ID. BikriBill calculates tax, round-off and total in whole paise.',
        },
        {
          number: '03',
          title: 'Share and track payment',
          description:
            'Print on A4, A5 or 4×6 thermal paper, share with the buyer and mark payments as money arrives.',
        },
      ],
    },
    cta: {
      heading: 'Explore the sample stockroom dashboard',
      description:
        'Look through sample GST invoices, sales charts and platform breakdowns before login and database setup are added.',
      button: 'Start billing',
    },
    footer: {
      copyright: '© 2026 BikriBill. Simple GST billing for Indian online sellers.',
      disclaimer:
        'Preview build with sample data only. GST rates in this preview are for demonstration.',
    },
  },

  shell: {
    openMenu: 'Open menu',
    closeMenu: 'Close menu',
    searchPlaceholder: 'Search invoice, customer or order ID',
    searchLabel: 'Search invoices',
    newInvoice: 'New invoice',
    profileMenuLabel: 'Open profile menu',
    profileSampleWorkspace: 'Sample workspace',
    profileAccountSettings: 'Business settings',
    profileHome: 'Public home page',
    sidebarNote: 'All figures are in ₹ (INR) and dates follow Asia/Kolkata time.',
  },

  dashboard: {
    title: 'Dashboard',
    subtitle: 'A quick check of your sales, pending payments and stock across all platforms.',
    kpis: {
      salesThisMonth: 'Sales this month',
      salesThisMonthHint: 'Compared with last month',
      moneyToReceive: 'Money to receive',
      moneyToReceiveHint: 'open invoices',
      moneyToPay: 'Money to pay',
      moneyToPayHint: 'pending supplier bills',
      lowStockItems: 'Low-stock items',
      lowStockItemsHint: 'variants need restocking',
    },
    salesChart: {
      title: 'Sales for the last 6 months',
      subtitle: 'Total invoiced value in ₹',
    },
    platformChart: {
      title: 'Sales by platform',
      subtitle: 'Where your orders came from this month',
      ordersLabel: 'orders',
    },
    recentInvoices: {
      title: 'Recent invoices',
      subtitle: 'Latest sample GST bills across your channels',
      viewAll: 'View all invoices',
    },
  },

  invoices: {
    title: 'Invoices',
    subtitle: 'All GST bills created for your online and direct orders.',
    newInvoiceButton: 'New invoice',
    searchPlaceholder: 'Search invoice no., customer or order ID',
    searchLabel: 'Filter invoices by text',
    statusFilterLabel: 'Status',
    allStatuses: 'All statuses',
    platformFilterLabel: 'Platform',
    allPlatforms: 'All platforms',
    showingPrefix: 'Showing',
    showingOf: 'of',
    showingSuffix: 'invoices',
    noResultsTitle: 'No matching invoices',
    noResultsDescription: 'Try a different search word or clear the status and platform filters.',
    columns: {
      invoiceNo: 'Invoice no.',
      date: 'Date',
      customer: 'Customer',
      platform: 'Platform',
      orderId: 'Order ID',
      amount: 'Amount',
      status: 'Status',
      action: 'Action',
    },
  },

  invoiceView: {
    titlePrefix: 'Invoice',
    subtitle: 'Printable GST tax invoice layout with selectable paper size.',
    taxInvoiceLabel: 'TAX INVOICE',
    originalForRecipient: 'Original for Recipient',
    paperSizeLabel: 'Paper size',
    printButton: 'Print',
    downloadPdfHint: 'Use Print → Save as PDF to share a file.',
    sampleRateNote:
      'Sample GST rate applied for demonstration only. Rates will come from dated database rules.',
    meta: {
      invoiceNo: 'Invoice No.',
      invoiceDate: 'Invoice Date',
      dueDate: 'Due Date',
      orderId: 'Order ID',
      platform: 'Platform',
      placeOfSupply: 'Place of Supply',
      status: 'Payment Status',
    },
    parties: {
      seller: 'Sold by (Seller)',
      buyer: 'Billed to (Buyer)',
      gstin: 'GSTIN',
      unregistered: 'Unregistered buyer',
      phone: 'Phone',
      state: 'State',
    },
    table: {
      item: 'Item & variant',
      hsn: 'HSN',
      qty: 'Qty',
      rate: 'Rate',
      taxable: 'Taxable value',
      cgst: 'CGST',
      sgst: 'SGST',
      igst: 'IGST',
      total: 'Total',
    },
    totals: {
      taxableSubtotal: 'Taxable value',
      cgst: 'CGST',
      sgst: 'SGST',
      igst: 'IGST',
      roundOff: 'Round off',
      grandTotal: 'Grand total',
      amountPaid: 'Paid so far',
      balanceDue: 'Balance due',
      amountInWords: 'Amount in words',
    },
    bank: {
      heading: 'Bank details',
      accountName: 'Account name',
      bankName: 'Bank',
      accountNumber: 'Account no.',
      ifsc: 'IFSC',
      branch: 'Branch',
      upi: 'UPI ID',
    },
    signature: {
      forPrefix: 'For',
      authorisedSignatory: 'Authorised signatory',
      computerGenerated: 'Thank you for your order.',
    },
  },

  emptyPages: {
    orders: {
      title: 'Orders',
      description: 'Keep incoming orders from every platform ready to turn into GST bills.',
      emptyTitle: 'Orders will appear here',
      emptyBody:
        'Once connected, you will see new Amazon, Flipkart, Meesho, website, Instagram and WhatsApp orders here, with quick links to create invoices and mark dispatches.',
      actionLabel: 'Add order',
    },
    products: {
      title: 'Products',
      description: 'Manage kitchenware, bottles, lunch boxes and home items with HSN codes.',
      emptyTitle: 'Your product list will appear here',
      emptyBody:
        'You will be able to add each product with its colour and size variants, HSN code, selling price and dated GST tax group.',
      actionLabel: 'Add product',
    },
    stock: {
      title: 'Stock',
      description: 'Track how many pieces are left for each colour and size variant.',
      emptyTitle: 'Live stock counts will appear here',
      emptyBody:
        'See current stock by variant, low-stock alerts, purchase additions, invoice deductions and return restocks in one clear table.',
      actionLabel: 'Update stock',
    },
    customers: {
      title: 'Customers',
      description: 'View buyers, delivery states, GSTIN numbers and pending balances.',
      emptyTitle: 'Your customers will appear here',
      emptyBody:
        'Save repeat buyers and wholesale shops with their billing address, state code for CGST/IGST rules, phone number and full invoice history.',
      actionLabel: 'Add customer',
    },
    suppliers: {
      title: 'Suppliers',
      description: 'Keep vendor contact details, GSTINs and amounts you still owe them.',
      emptyTitle: 'Your suppliers will appear here',
      emptyBody:
        'Track manufacturers and wholesalers you buy stock from, along with their bills and pending payables.',
      actionLabel: 'Add supplier',
    },
    purchases: {
      title: 'Purchases',
      description: 'Record stock bought from suppliers so inventory and input tax stay accurate.',
      emptyTitle: 'Purchase bills will appear here',
      emptyBody:
        'Enter supplier invoices to automatically add received quantities to your stockroom and track money to pay.',
      actionLabel: 'Add purchase',
    },
    payments: {
      title: 'Payments',
      description: 'Record money received from buyers and money paid to suppliers.',
      emptyTitle: 'Payment entries will appear here',
      emptyBody:
        'Track UPI, bank transfer, cash and marketplace settlement payouts linked directly to invoices and purchase bills.',
      actionLabel: 'Record payment',
    },
    expenses: {
      title: 'Expenses',
      description: 'Log packing boxes, courier charges, ads and everyday business costs.',
      emptyTitle: 'Business expenses will appear here',
      emptyBody:
        'Keep simple entries for cartons, bubble wrap, shipping labels, rent and staff costs so you know your real monthly margin.',
      actionLabel: 'Add expense',
    },
    returns: {
      title: 'Returns',
      description: 'Track returned orders, credit notes and whether items came back sellable.',
      emptyTitle: 'Order returns will appear here',
      emptyBody:
        'Log customer and courier returns by order ID, decide whether to add items back to stock, and update invoice balances cleanly.',
      actionLabel: 'Record return',
    },
    reports: {
      title: 'Reports',
      description: 'Simple monthly sales, GST and platform summaries for your records.',
      emptyTitle: 'Your business reports will appear here',
      emptyBody:
        'Export clear monthly sales totals, CGST/SGST/IGST summaries, HSN breakdowns and unpaid bill lists for your CA.',
      actionLabel: 'Download report',
    },
    settings: {
      title: 'Settings',
      description: 'Business profile, GSTIN, invoice numbering, bank details and language.',
      emptyTitle: 'Business settings will appear here',
      emptyBody:
        'Update your shop name, Gujarat/state address, GSTIN, bank and UPI details, thermal/A4 print defaults, and language preferences (English, Hindi, Gujarati).',
      actionLabel: 'Save settings',
    },
  },

  states: {
    loadingTitle: 'Loading screen',
    loadingDescription: 'Getting your BikriBill workspace ready...',
    errorTitle: 'Something went wrong',
    errorDescription:
      'We could not display this screen right now. Please try again or return to the dashboard.',
    notFoundTitle: 'Page not found',
    notFoundDescription:
      'That page or invoice does not exist. Check the web address or go back to a known screen.',
  },
} as const;
