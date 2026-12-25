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
  payglocal: {
    chips: ["Business details", "Documents", "Video KYC"],
    documents: ["Business details and documents for your business type", "Video verification call"],
    review: "Usually within 24 hours after video verification, subject to approval",
    url: "https://payglocal.in/international-payment-gateway",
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
  "stripe-us": {
    chips: ["EIN or SSN", "Photo ID", "US bank account", "Website"],
    documents: ["Legal business name and EIN (or SSN for sole proprietors)", "Government-issued photo ID of account representative and beneficial owners", "US bank account for payouts", "Live website or product description"],
    url: "https://docs.stripe.com/get-started/account/set-up",
  },
  "paypal-us": {
    chips: ["EIN or SSN", "Government ID", "US bank account", "Business info"],
    documents: ["Legal business name and EIN (or SSN for sole proprietors)", "Account owner identity details and government-issued ID", "US bank account for withdrawals"],
    url: "https://www.paypal.com/us/business/getting-started",
  },
  "square-us": {
    chips: ["Business details", "Government ID", "US bank account"],
    documents: ["Legal business name, address and tax registration (EIN or SSN)", "Government-issued photo ID of the account owner", "US bank account for deposits"],
    url: "https://squareup.com/help/us/en/article/5095-identity-verification",
  },
  "stripe-eu": {
    chips: ["Company registry", "Owner ID", "IBAN bank account", "Website"],
    documents: ["Business registration details and VAT number if applicable", "Government ID for legal representatives and beneficial owners", "Eurozone IBAN bank account", "Live website or product details"],
    url: "https://docs.stripe.com/get-started/account/set-up",
  },
  "mollie-eu": {
    chips: ["Company registry", "UBO photo ID", "Business IBAN", "Live website"],
    documents: ["Official business registration (registered businesses only)", "Government ID for legal representatives and UBOs", "Verified business IBAN bank account", "Live website with product descriptions and pricing"],
    url: "https://help.mollie.com/hc/en-us",
  },
  "stripe-ca": {
    chips: ["Business number", "Photo ID", "Canadian bank", "Website"],
    documents: ["Canadian business registration details", "Government-issued photo ID of account owner and directors", "Canadian bank account in CAD", "Live website or product description"],
    url: "https://docs.stripe.com/get-started/account/set-up",
  },
  "square-ca": {
    chips: ["Business details", "Government ID", "Canadian bank"],
    documents: ["Business registration details and address", "Government-issued photo ID of the account owner", "Canadian bank account for deposits"],
    url: "https://squareup.com/help/ca/en/article/5095-identity-verification",
  },
  "stripe-au": {
    chips: ["ABN or ACN", "Photo ID", "Australian bank", "Website"],
    documents: ["Australian Business Number (ABN) or company registration (ACN)", "Government-issued photo ID of representative and beneficial owners", "Australian bank account for payouts", "Live website or product description"],
    url: "https://docs.stripe.com/get-started/account/set-up",
  },
  "square-au": {
    chips: ["ABN or ACN", "Government ID", "Australian bank"],
    documents: ["Business registration (ABN or ACN) and address", "Government-issued photo ID of the account owner", "Australian bank account for deposits"],
    url: "https://squareup.com/help/au/en/article/5095-identity-verification",
  },
  "stripe-sg": {
    chips: ["ACRA UEN", "NRIC or passport", "SG bank account", "Website"],
    documents: ["Singapore ACRA registration (UEN) and business details", "NRIC or passport of representatives and beneficial owners", "Singapore bank account for payouts", "Live website or product description"],
    url: "https://docs.stripe.com/get-started/account/set-up",
  },
  "hitpay-sg": {
    chips: ["CorpPass or ACRA", "NRIC or passport", "SG bank account"],
    documents: ["CorpPass / MyInfo Business, or ACRA Business Profile", "NRIC or passport for beneficial owners (>25%)", "Singapore business bank account"],
    url: "https://docs.hitpayapp.com/",
  },
  "stripe-ae": {
    chips: ["Trade licence", "Emirates ID", "UAE bank account", "Website"],
    documents: ["Valid UAE trade licence and company details", "Emirates ID or passport of representatives and owners", "UAE bank account in AED", "Live website or product description"],
    url: "https://docs.stripe.com/get-started/account/set-up",
  },
  "ziina-ae": {
    chips: ["Trade licence", "Emirates ID", "UAE bank account", "Website"],
    documents: ["Valid UAE trade licence covering commercial activity", "Emirates ID of business owner and authorised signatories", "UAE business bank account for settlement", "Live website or app with refund and privacy policies"],
    url: "https://ziina.com/business",
  },
  "stripe-br": {
    chips: ["CNPJ or CPF", "Photo ID", "Brazilian bank", "Website"],
    documents: ["CNPJ (company) or CPF registration details", "Government-issued photo ID of representatives and owners", "Brazilian bank account in BRL", "Live website or product description"],
    url: "https://docs.stripe.com/get-started/account/set-up",
  },
  "mercado-pago-br": {
    chips: ["CPF or CNPJ", "Photo ID", "Brazilian bank"],
    documents: ["CPF (individuals) or CNPJ (companies)", "Government photo ID and identity verification check", "Brazilian bank account for withdrawals"],
    url: "https://www.mercadopago.com.br/ajuda",
  },
  "stripe-mx": {
    chips: ["RFC tax ID", "Photo ID", "CLABE bank", "Website"],
    documents: ["Mexican RFC tax registration and business details", "Government-issued photo ID of representatives and owners", "Mexican CLABE bank account in MXN", "Live website or product description"],
    url: "https://docs.stripe.com/get-started/account/set-up",
  },
  "mercado-pago-mx": {
    chips: ["RFC or CURP", "INE or passport", "CLABE bank"],
    documents: ["INE or passport and identity check", "RFC tax registration for business accounts", "Mexican CLABE bank account for payouts"],
    url: "https://www.mercadopago.com.mx/ayuda",
  },
  "paymongo-ph": {
    chips: ["DTI or SEC papers", "Government ID", "TIN", "PH bank account"],
    documents: ["DTI (sole proprietorship) or SEC (corporation/partnership) registration", "Government-issued ID and selfie check of authorised representative", "BIR Tax Identification Number (TIN)", "Philippine bank account for settlement"],
    url: "https://developers.paymongo.com/docs/onboarding",
  },
  "xendit-ph": {
    chips: ["DTI or SEC papers", "BIR registration", "Representative ID", "PH bank account"],
    documents: ["Formal business registration (DTI or SEC)", "BIR registration and corporate details", "Government ID of the authorised representative", "Philippine business bank account"],
    url: "https://docs.xendit.co/",
  },
  polar: {
    chips: ["Government ID", "Selfie check", "Stripe Express", "Live website"],
    documents: ["Government ID and selfie check via Stripe Identity", "Connected Stripe Connect Express payout account", "Live product website and clear product description"],
    review: "Automated initial check with background compliance review",
    url: "https://polar.sh/docs/merchant-of-record/account-reviews",
  },
};
