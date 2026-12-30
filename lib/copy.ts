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
    imports: 'Imports',
    statements: 'Statements',
    gst_reports: 'GST Reports',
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

  auth: {
    common: {
      emailLabel: 'Email address',
      emailPlaceholder: 'you@example.com',
      passwordLabel: 'Password',
      passwordPlaceholder: 'At least 10 characters',
      confirmPasswordLabel: 'Confirm password',
      confirmPasswordPlaceholder: 'Type the password again',
      fullNameLabel: 'Full name',
      fullNamePlaceholder: 'Ramesh Patel',
      showPassword: 'Show password',
      hidePassword: 'Hide password',
      backToHome: 'Back to home',
      logout: 'Log out',
      loggingOut: 'Logging out...',
    },
    login: {
      title: 'Log in to BikriBill',
      subtitle: 'Enter your email and password to open your business workspace.',
      submit: 'Log in',
      submitting: 'Logging in...',
      forgotLink: 'Forgot password?',
      noAccountPrefix: 'New to BikriBill?',
      signupLink: 'Create an account',
    },
    signup: {
      title: 'Create your BikriBill account',
      subtitle: 'Sign up with your email and a strong password (at least 10 characters).',
      submit: 'Create account',
      submitting: 'Creating account...',
      hasAccountPrefix: 'Already have an account?',
      loginLink: 'Log in',
      passwordMismatch: 'Both passwords must match.',
      passwordHint: 'Use at least 10 characters.',
      nameRequired: 'Please enter your full name.',
    },
    forgotPassword: {
      title: 'Forgot your password?',
      subtitle: 'Enter your email address. If an account exists, we will send a reset link.',
      submit: 'Send reset link',
      submitting: 'Sending...',
      successTitle: 'Check your email',
      successMessage:
        'If an account exists for that email address, we have sent a password reset link. Please check your inbox and spam folder.',
      backToLogin: 'Back to login',
    },
    resetPassword: {
      title: 'Set a new password',
      subtitle: 'Choose a new password with at least 10 characters.',
      newPasswordLabel: 'New password',
      submit: 'Update password',
      submitting: 'Updating...',
      successMessage: 'Your password has been updated. Redirecting to your workspace...',
      invalidSessionMessage:
        'This reset link is invalid or has expired. Please request a new reset link.',
      requestNewLink: 'Request a new link',
    },
    checkEmail: {
      title: 'Check your email',
      signupMessage:
        'If this email can receive an account confirmation link, we have sent one. Open the link in your inbox to confirm your account, then log in.',
      resetMessage:
        'If an account exists for that email, we have sent a password reset link. Check your inbox and spam folder.',
      loginButton: 'Go to login',
      homeButton: 'Back to home',
    },
    confirm: {
      errorTitle: 'Link expired or invalid',
      errorMessage:
        'This confirmation or reset link could not be verified. It may have expired or already been used.',
      loginButton: 'Go to login',
      forgotButton: 'Request a new link',
    },
    errors: {
      invalidCredentials: 'Email or password is incorrect. Please check and try again.',
      emailNotConfirmed:
        'Please confirm your email address first. Check your inbox for the confirmation link.',
      expiredLink: 'This link has expired or is invalid. Please request a new one.',
      tooManyAttempts: 'Too many attempts. Please wait a few minutes and try again.',
      passwordTooShort: 'Password must be at least 10 characters long.',
      invalidEmail: 'Please enter a valid email address.',
      generic: 'We could not complete that request right now. Please try again.',
    },
  },

  onboarding: {
    title: 'Set up your business',
    subtitle: 'Three quick steps before you open your dashboard.',
    addAnotherTitle: 'Add another business',
    addAnotherSubtitle: 'Set up a new business under your existing BikriBill account.',
    stepLabel: 'Step',
    ofLabel: 'of',
    steps: {
      business: 'Business',
      gst: 'GST details',
      selling: 'Selling & bills',
    },
    fields: {
      businessName: 'Business name',
      businessNamePlaceholder: 'Kaveri Homeware Co.',
      legalName: 'Legal name (optional)',
      legalNamePlaceholder: 'Same as business name if left blank',
      phone: 'Phone number (optional)',
      phonePlaceholder: '+91 98250 11223',
      addressLine1: 'Address line 1',
      addressLine1Placeholder: 'Plot 14, GIDC Phase 2',
      addressLine2: 'Address line 2 (optional)',
      addressLine2Placeholder: 'Near Ring Road Circle',
      city: 'City',
      cityPlaceholder: 'Ahmedabad',
      state: 'State / Union territory',
      statePlaceholder: 'Select state',
      pincode: 'Pincode',
      pincodePlaceholder: '380001',
      hasGstinYes: 'I have a GSTIN',
      hasGstinNo: 'I do not have a GSTIN',
      gstin: 'GSTIN (15 characters)',
      gstinPlaceholder: '24AABCK1234F1Z5',
      gstinFormatNote:
        'Note: This checks only the GSTIN format, check digit, and state code — not whether the GSTIN is active on the GST portal.',
      enrolmentNo: 'Enrolment ID (optional)',
      enrolmentNoPlaceholder: 'For sellers without GSTIN on e-commerce',
      sellingHint: 'Choose the channels you sell on and give each seller account a clear name.',
      accountNamePlaceholder: 'Seller account name',
      invoicePrefix: 'Invoice number prefix',
      invoicePrefixPlaceholder: 'BB',
      invoicePrefixHint: '1 to 6 letters or numbers. Full invoice number must be at most 16 characters.',
      liveExample: 'Live invoice number example',
    },
    actions: {
      next: 'Continue',
      back: 'Back',
      finish: 'Complete setup',
      saving: 'Saving business...',
      cancelToApp: 'Back to dashboard',
    },
    validation: {
      businessNameRequired: 'Please enter your business name.',
      stateRequired: 'Please select your state.',
      pincodeInvalid: 'Pincode must be 6 digits.',
      channelRequired: 'Please choose at least one selling channel.',
      accountNameRequired: 'Please give a name to each selected seller account.',
    },
  },

  workspace: {
    switchBusiness: 'Switch business',
    addAnotherBusiness: 'Add another business',
    activeLabel: 'Active',
    roleLabels: {
      owner: 'Owner',
      admin: 'Admin',
      staff: 'Staff',
      accountant: 'Accountant',
    },
    samplePagesBanner:
      'Preview numbers shown below are sample data. Your real business details are active in the top bar and Settings.',
  },

  settings: {
    title: 'Settings',
    subtitle: 'Manage your real business details, GST registrations, selling accounts, and profile.',
    readOnlyBanner: 'You have view-only access. Only owners and admins can edit business settings.',
    saved: 'Changes saved.',
    tabs: {
      business: 'Business',
      gst: 'GSTINs',
      accounts: 'Selling accounts',
      invoiceSeries: 'Invoice prefix',
      locations: 'Stock locations',
      team: 'Team',
      profile: 'My profile',
    },
    business: {
      heading: 'Business details',
      saveButton: 'Save business details',
    },
    gst: {
      heading: 'GST registrations',
      subtitle: 'Add more than one GSTIN if you sell from multiple states. Records with linked data cannot be deleted; mark them inactive instead.',
      addButton: 'Add GST registration',
      inactiveBadge: 'Inactive',
      activeBadge: 'Active',
      defaultBadge: 'Default',
      noGstin: 'No GSTIN (unregistered)',
      deactivate: 'Mark inactive',
      reactivate: 'Mark active',
    },
    accounts: {
      heading: 'Selling accounts',
      subtitle: 'Each seller account on Amazon, Flipkart, Meesho, Direct, or Other.',
      addButton: 'Add selling account',
      platformLabel: 'Platform',
      accountNameLabel: 'Account name',
      sellerCodeLabel: 'Seller code / merchant ID (optional)',
      deactivate: 'Mark inactive',
      reactivate: 'Mark active',
    },
    invoiceSeries: {
      heading: 'Invoice number prefix',
      subtitle: 'An invoice prefix cannot be changed once invoices have been created in that series.',
      lockedNote: 'Locked because invoices already exist in this series.',
      saveButton: 'Update prefix',
      nextNumberLabel: 'Next number',
      financialYearLabel: 'Financial year',
    },
    locations: {
      heading: 'Stock locations',
      subtitle: 'Own godowns and marketplace warehouses where your stock is kept.',
      addButton: 'Add stock location',
      locationNameLabel: 'Location name',
      locationTypeLabel: 'Type',
      godown: 'Own godown',
      marketplaceWarehouse: 'Marketplace warehouse',
      other: 'Other',
    },
    team: {
      heading: 'Team members',
      subtitle: 'Current active members with access to this business.',
      inviteButton: 'Invite member',
      roleColumn: 'Role',
      statusColumn: 'Status',
      memberColumn: 'Member',
    },
    profile: {
      heading: 'My profile',
      subtitle: 'Your personal name and phone number shown in the top bar.',
      saveButton: 'Save profile',
    },
    bank: {
      heading: 'Bank details for invoices',
      subtitle:
        'Shown on newly finalised invoices. Only owners and admins can view or edit bank accounts.',
      addButton: 'Add bank account',
      accountNameLabel: 'Account name',
      bankNameLabel: 'Bank name',
      accountNumberLabel: 'Account number',
      ifscLabel: 'IFSC code',
      branchLabel: 'Branch',
      upiLabel: 'UPI ID (optional)',
      defaultBadge: 'Default',
      setDefault: 'Set default',
    },
  },

  catalog: {
    products: {
      title: 'Products',
      subtitle: 'Add kitchenware, tumblers and home items with SKUs, HSN codes and GST rates.',
      addButton: 'Add product',
      editButton: 'Edit',
      importCsvButton: 'Import CSV',
      exportCsvButton: 'Export CSV',
      searchPlaceholder: 'Search product name, SKU or brand',
      allCategories: 'All categories',
      emptyTitle: 'No products yet',
      emptyBody:
        'Add your first product with its variants, HSN code and GST rate — or import from a CSV file.',
      hsnNote: 'Pick the HSN code yourself. BikriBill never guesses HSN codes or GST rates.',
      inactiveBadge: 'Inactive',
      activeBadge: 'Active',
    },
    stock: {
      title: 'Stock',
      subtitle: 'Live stock by variant and location, calculated strictly from stock movements.',
      lowStockOnly: 'Low stock only',
      allLocations: 'All locations',
      openingButton: 'Opening stock',
      addButton: 'Add stock',
      reduceButton: 'Reduce stock',
      transferButton: 'Transfer',
      damagedButton: 'Mark damaged',
      historyTitle: 'Movement history',
      emptyTitle: 'No stock movements yet',
      emptyBody: 'Add opening stock for your product variants to start tracking inventory.',
    },
    customers: {
      title: 'Customers',
      subtitle: 'Manage buyers for direct and B2B invoices.',
      addButton: 'Add customer',
      searchPlaceholder: 'Search name, phone or GSTIN',
      emptyTitle: 'No customers yet',
      emptyBody: 'Add a customer here or directly while creating an invoice.',
      duplicateWarning: 'A customer with the same phone or GSTIN already exists. You can still save if this is intentional.',
    },
    suppliers: {
      title: 'Suppliers',
      subtitle: 'Keep supplier details, state codes and optional GSTINs.',
      addButton: 'Add supplier',
      searchPlaceholder: 'Search name, phone or GSTIN',
      emptyTitle: 'No suppliers yet',
      emptyBody: 'Add wholesalers or manufacturers you buy stock from.',
      duplicateWarning: 'A supplier with the same phone or GSTIN already exists. You can still save if this is intentional.',
    },
    directInvoices: {
      newButton: 'New invoice',
      draftBadge: 'Draft',
      finalBadge: 'Final',
      cancelledBadge: 'Cancelled',
      emptyTitle: 'No invoices yet',
      emptyBody: 'Create your first direct invoice for a customer or walk-in sale.',
      walkInCustomer: 'Walk-in customer',
      finaliseButton: 'Finalise invoice',
      saveDraftButton: 'Save draft',
      cancelInvoiceButton: 'Cancel invoice',
      shareWhatsAppButton: 'Share on WhatsApp',
      printPdfButton: 'Print / Save PDF',
      whatsappAttachHint:
        'Download/Save the PDF from Print first, then attach that PDF file in WhatsApp (no public link is created).',
      noGstinNote: 'Your business has no GSTIN, so zero GST will be charged and the bill title will be "Invoice".',
    },
  },
} as const;
