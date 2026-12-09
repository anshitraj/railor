/**
 * What each gateway asks a business for before it can take payments.
 *
 * Read from each company's own help or developer pages on `GATEWAYS_CHECKED`.
 * A gateway whose sign-up page was not read has no entry here and is shown as
 * "not checked", never guessed. Phrases are short on purpose: they sit on the
 * share card as well as on the comparison page.
 */

export interface GatewayKyc {
  /** The same, as up to four one-or-two-word chips for a share card. */
  chips: string[];
  /** The documents and checks asked for, as short phrases. */
  documents: string[];
  /** How long approval takes, only where the company says so. */
  review?: string;
  /** The company page this was read from. */
  url: string;
}

const dodo: GatewayKyc = {
  chips: ["Government ID", "Selfie check", "Website", "Bank account"],
  documents: [
    "Government ID and a selfie check",
    "A live website with pricing, terms and refund policy",
    "Bank account in your own name",
    "Companies: incorporation certificate and IDs of directors and 10% owners",
  ],
  review: "Most reviews take 1 to 3 business days",
  url: "https://docs.dodopayments.com/miscellaneous/verification-process",
};

/** Keyed by `Gateway.id`. */
export const GATEWAY_KYC: Record<string, GatewayKyc> = {
  razorpay: {
    chips: ["PAN", "GST", "Signatory ID", "Bank proof"],
    documents: ["PAN", "GST certificate if registered", "Signatory's ID and address proof", "Bank account check (₹1 test deposit, or proof)"],
    url: "https://razorpay.com/docs/payments/business-types-kyc-documents",
  },
  cashfree: {
    chips: ["PAN", "Business registration", "Cancelled cheque", "Address proof"],
    documents: ["PAN", "Business registration document", "Cancelled cheque or bank statement", "Address proof for individuals"],
    review: "Usually active within 24 working hours of documents, subject to checks",
    url: "https://cashfree.com/docs/help/account/faq",
  },
  phonepe: {
    chips: ["PAN", "GST or registration", "Aadhaar or passport", "Bank proof"],
    documents: ["PAN", "Business proof such as GST or registration", "Cancelled cheque or bank statement", "Signatory's PAN or ID"],
    url: "https://business.phonepe.com/articles/what-documents-are-required-for-payment-gateway-registration-in-india-complete-guide-2026",
  },
  payu: {
    chips: ["PAN", "Aadhaar or passport", "Address proof", "Bank proof"],
    documents: ["Business PAN", "Proof of identity", "Proof of address", "Business proof", "Bank account proof"],
    url: "https://docs.payu.in/docs/set-up-your-account",
  },
  "stripe-in": {
    chips: ["Registration", "GSTIN or IEC"],
    documents: ["Business registration document", "GSTIN or IEC if you have one"],
    url: "https://stripe.com/guides/rbi-guidelines-kyc-direction",
  },
  "stripe-gb": {
    chips: ["Business details", "Documents by country"],
    documents: ["Details of your business and product", "Verification documents Stripe asks for, by country"],
    url: "https://docs.stripe.com/get-started/account/set-up",
  },
  "dodo-in": dodo,
  dodo,
  "paystack-ng": {
    chips: ["ID", "BVN", "Bank account", "CAC papers"],
    documents: ["Starter: ID, BVN and a personal bank account", "Company: CAC papers, TIN, directors' BVN and ID", "Proof of address"],
    url: "https://support.paystack.com/en/articles/2123970",
  },
  "flutterwave-ng": {
    chips: ["BVN", "NIN", "ID", "Business registration"],
    documents: ["Starter: BVN, NIN and a valid ID", "Company: registration documents and IDs of owners and directors", "A working website and social page"],
    url: "https://flutterwave.com/ng/support/general/what-are-the-requirements-for-using-flutterwave",
  },
  "flutterwave-ke": {
    chips: ["National ID or passport", "Business documents"],
    documents: ["Kenya national ID, passport or driving licence", "Business documents, by type of entity"],
    url: "https://developer.flutterwave.com/docs/kenya",
  },
  yoco: {
    chips: ["SA bank account", "ID or passport", "Address"],
    documents: ["South African bank account", "Photo of ID or passport", "Delivery address, email and SA phone number"],
    url: "https://yoco.com/za/discover/small-business",
  },
  creem: {
    chips: ["Government ID", "Business documents"],
    documents: ["Government ID", "Business documents if you are a company", "Extra checks for restricted products"],
    url: "https://docs.creem.io/guides/faq",
  },
  paddle: {
    chips: ["Website review", "Business details", "Owner ID"],
    documents: ["A live website and terms that name the seller", "Business details, not for sole traders", "ID check of a business owner"],
    url: "https://www.paddle.com/help/start/account-verification",
  },
  paystrax: {
    chips: ["Incorporation certificate", "Articles", "Utility bill", "Bank statement"],
    documents: ["Company: incorporation certificate, articles, registrar extract", "ID, utility bill or bank statement", "A bank account to settle into"],
    review: "Up to a few days; longer for complex or higher-risk businesses",
    url: "https://paystrax.com/faq/onboarding/what-documents-do-i-need-to-provide-to-start-onboarding",
  },
};
