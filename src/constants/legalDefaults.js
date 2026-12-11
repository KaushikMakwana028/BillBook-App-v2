/**
 * Default structured Privacy Policy & Terms and Conditions data.
 * Matches the backend API structure and is used as fallback if offline.
 */

export const DEFAULT_CONTACT = {
  email: 'contact@visiontechnolabs.com',
  phone: '+91 8128966157',
  website: 'https://visiontechnolabs.com',
};

export const DEFAULT_PRIVACY_POLICY = {
  slug: 'privacy-policy',
  title: 'Privacy Policy',
  subtitle: 'How billbook24 collects, uses & protects your business data',
  version: '1.0',
  last_updated: '11 December 2026',
  company_name: 'Vision Technolabs',
  app_name: 'billbook24',
  contact: DEFAULT_CONTACT,
  summary:
    'Your invoices, inventory, and customer records belong strictly to your business. Razorpay handles subscription payments securely without storing your card or UPI PIN on billbook24 servers, and you can permanently delete your account anytime.',
  sections: [
    {
      id: 'overview',
      icon: 'shield-checkmark-outline',
      title: 'Overview & Data Controller',
      body: 'Welcome to billbook24, operated by Vision Technolabs (Naroda, Ahmedabad, Gujarat, India). We respect your privacy and are committed to safeguarding the business, customer, and personal information you entrust to us while using our mobile application and web services.',
      bullets: [],
    },
    {
      id: 'collection',
      icon: 'folder-open-outline',
      title: 'Information We Collect',
      body: 'To deliver GST and non-GST invoicing, inventory tracking, customer ledger management, and subscription billing, billbook24 collects only the data necessary to run your account.',
      bullets: [
        'Account & Business Details: Name, mobile number, email address, business name, GSTIN, business address, bank details, and authorized signature image.',
        'Billing & Inventory Records: Products, categories, barcodes, stock quantities, customer/party contact details, and sales invoices you generate.',
        'Device Permissions (On-Demand): Camera access for scanning product barcodes and Photo Library access for uploading business logos, product images, or signatures.',
      ],
    },
    {
      id: 'usage',
      icon: 'analytics-outline',
      title: 'How We Use Your Information',
      body: 'Your information is used strictly to operate and improve billbook24 features for your business.',
      bullets: [
        'Authenticate your account securely via OTP verification.',
        'Create customizable invoices, downloadable PDF bills, tax breakdowns, and product barcodes.',
        'Send invoices and payment reminders to your customers via WhatsApp when initiated by you.',
        'Manage your 30-day Free Trial and active subscription plans.',
        'Provide timely customer and technical support.',
      ],
    },
    {
      id: 'payments',
      icon: 'card-outline',
      title: 'Payments & Third-Party Services',
      body: 'Subscription upgrades are processed securely through Razorpay in INR. billbook24 never collects, views, or stores your UPI PIN, credit/debit card numbers, or net-banking credentials. We store only order references, payment IDs, plan duration, and payment verification status.\n\nWe never sell, rent, or trade your customer lists, product pricing, or sales records to any third party.',
      bullets: [],
    },
    {
      id: 'security',
      icon: 'lock-closed-outline',
      title: 'Data Storage & Security',
      body: 'All API communications are transmitted over encrypted HTTPS/TLS with JWT authentication and strict per-business data isolation using Asia/Kolkata audit timestamps.',
      bullets: [],
    },
    {
      id: 'rights',
      icon: 'trash-outline',
      title: 'Your Rights & Permanent Account Deletion',
      body: 'You retain full ownership of your business data. You may update your Business Profile or permanently delete your account at any time directly inside the app via More -> Delete account (typing DELETE removes your profile, invoices, products, customers, and uploaded files).',
      bullets: [],
    },
    {
      id: 'updates',
      icon: 'refresh-circle-outline',
      title: 'Policy Updates',
      body: 'We may update this Privacy Policy from time to time as new billbook24 features are released. Continued use of the app after updates constitutes acceptance of the revised policy.',
      bullets: [],
    },
    {
      id: 'contact',
      icon: 'mail-outline',
      title: 'Contact Us',
      body: 'If you have any questions or requests regarding your privacy or data, please reach out to Vision Technolabs using the contact details below.',
      bullets: [],
    },
  ],
};

export const DEFAULT_TERMS_CONDITIONS = {
  slug: 'terms-and-conditions',
  title: 'Terms & Conditions',
  subtitle: 'Rules, subscription terms & responsibilities for using billbook24',
  version: '1.0',
  last_updated: '11 December 2026',
  company_name: 'Vision Technolabs',
  app_name: 'billbook24',
  contact: DEFAULT_CONTACT,
  summary:
    'Includes a 30-day Free Trial counted from account creation, INR subscription plans via Razorpay, full ownership of your business records, and standard acceptable-use terms governed under Indian law.',
  sections: [
    {
      id: 'acceptance',
      icon: 'checkmark-done-circle-outline',
      title: 'Acceptance of Terms',
      body: 'By downloading, registering on, or using the billbook24 application (operated by Vision Technolabs), you agree to comply with these Terms and Conditions. If you do not agree with these terms, please discontinue using the application.',
      bullets: [],
    },
    {
      id: 'purpose',
      icon: 'receipt-outline',
      title: 'Application Purpose',
      body: 'billbook24 is a mobile billing, invoicing, inventory, and customer management platform designed to help businesses generate GST/non-GST bills, scan barcodes, track stock, and share invoices cleanly with customers.',
      bullets: [],
    },
    {
      id: 'accounts',
      icon: 'person-circle-outline',
      title: 'User Accounts & OTP Verification',
      body: 'To access billing features, you must register with a valid mobile number and email address verified via OTP. You are responsible for safeguarding your device, login session, and all billing activities performed under your account.',
      bullets: [],
    },
    {
      id: 'subscriptions',
      icon: 'pricetags-outline',
      title: 'Free Trial, Subscriptions & Plan Expiry',
      body: 'Every new registered account receives an automatic 30-day Free Trial calculated from the account creation date. Upon expiration of your Free Trial or paid plan (1 Month, 6 Months, or 12 Months), operational features are restricted until an active plan is purchased via Razorpay.\n\nPaid subscription charges are billed in INR, activated immediately upon successful payment verification, and are non-transferable.',
      bullets: [],
    },
    {
      id: 'invoices',
      icon: 'document-text-outline',
      title: 'Invoices, Tax & Customer Data',
      body: 'You retain complete ownership of all invoices, product catalogs, stock records, and customer lists entered in billbook24. You are solely responsible for the accuracy of GSTIN, tax rates, discounts, invoice totals, and lawful WhatsApp communication with your customers.',
      bullets: [],
    },
    {
      id: 'acceptable-use',
      icon: 'ban-outline',
      title: 'Acceptable Use',
      body: 'You agree not to misuse billbook24, attempt unauthorized API access, bypass subscription restrictions, reverse engineer the platform, or generate fraudulent or unlawful invoices.',
      bullets: [],
    },
    {
      id: 'suspension',
      icon: 'trash-outline',
      title: 'Account Suspension & Deletion',
      body: 'We reserve the right to suspend accounts that violate these Terms or abuse the platform. You may also permanently delete your account and all associated business records anytime via More -> Delete account.',
      bullets: [],
    },
    {
      id: 'liability',
      icon: 'shield-checkmark-outline',
      title: 'Limitation of Liability',
      body: 'billbook24 is provided on an "as-is" and "as-available" basis. To the maximum extent permitted by law, Vision Technolabs is not liable for indirect business losses, tax filing penalties, or third-party payment gateway or WhatsApp service interruptions.',
      bullets: [],
    },
    {
      id: 'law',
      icon: 'business-outline',
      title: 'Governing Law & Changes',
      body: 'These Terms are governed by the laws of India with jurisdiction in Ahmedabad, Gujarat. We may revise these Terms periodically, and continued use of billbook24 indicates acceptance of the updated terms.',
      bullets: [],
    },
    {
      id: 'contact',
      icon: 'mail-outline',
      title: 'Contact Us',
      body: 'If you have any questions regarding these Terms and Conditions, please contact Vision Technolabs using the details below.',
      bullets: [],
    },
  ],
};
