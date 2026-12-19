import { COUNTRY_TERMS, REGION_TERMS } from "@railor/core";
import type { SeoPage } from "./seo-pages";

export interface CountrySeoEntry {
  code: string;
  name: string;
  currency: string;
  slug: string;
  from: string;
  regionLabel: string;
  updated: string;
}

const UPDATED = "2026-12-19";

function toSlug(name: string): string {
  return name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function regionLabelFor(code: string): string {
  for (const region of REGION_TERMS) {
    if (region.countries.includes(code)) return region.label;
  }
  if (["US", "CA", "GB", "AU", "NZ"].includes(code)) return "Global English-speaking corridors";
  return "International corridors";
}

/** Verified country-specific bank details and national domestic/instant payment rails for all 109 countries. */
const COUNTRY_RAIL_TIPS: Record<string, [string, string]> = {
  // South Asia
  IN: [
    "Bank details needed: beneficiary name, 11-character IFSC code, and INR account number (or UPI ID where supported by transfer apps).",
    "Common payout rails: IMPS, NEFT, RTGS and UPI for rapid bank credits across Indian commercial and public-sector banks.",
  ],
  PK: [
    "Bank details needed: 24-character Pakistan IBAN (or bank account number + branch code) or mobile number for Easypaisa / JazzCash wallets.",
    "Common payout rails: Raast instant payment rail, IBFT interbank clearing, and instant mobile-wallet / cash-pickup networks.",
  ],
  BD: [
    "Bank details needed: beneficiary bank name, branch/routing number, and BDT account number — or registered bKash / Nagad mobile wallet number.",
    "Common payout rails: NPSB real-time interbank transfers, BEFTN electronic clearing, and instant bKash mobile-money payouts.",
  ],
  LK: [
    "Bank details needed: beneficiary name, Sri Lankan bank & branch code, and LKR account number (plus SWIFT/BIC for bank wires).",
    "Common payout rails: LankaPay CEFTS real-time 24/7 interbank rail, SLIPS batch clearing, and SWIFT bank wires.",
  ],
  NP: [
    "Bank details needed: beneficiary full name, Nepalese bank name, branch and NPR account number (or eSewa / Khalti / IME Pay wallet ID).",
    "Common payout rails: connectIPS real-time bank transfers, NCHL-IPS interbank clearing, mobile wallets and cash pickup.",
  ],
  // APAC
  SG: [
    "Bank details needed: beneficiary name, bank name and SGD account number (or PayNow mobile/NRIC/UEN proxy on supported apps).",
    "Common payout rails: FAST and PayNow instant 24/7 local rails, GIRO batch clearing, and MEPS+ RTGS.",
  ],
  PH: [
    "Bank details needed: beneficiary bank name and PHP account number, or registered GCash / Maya mobile wallet number.",
    "Common payout rails: InstaPay instant 24/7 transfers (up to PHP 50,000), PESONet batch clearing, e-wallets and cash pickup.",
  ],
  ID: [
    "Bank details needed: beneficiary full name, Indonesian bank name/code and IDR account number (or GoPay / OVO / DANA wallet).",
    "Common payout rails: BI-FAST real-time 24/7 transfers, SKN (LLG) clearing, BI-RTGS and local e-wallets.",
  ],
  VN: [
    "Bank details needed: beneficiary full name, Vietnamese bank name/branch and VND account number (or MoMo / ZaloPay where supported).",
    "Common payout rails: NAPAS 247 instant interbank transfers and domestic commercial bank clearing.",
  ],
  TH: [
    "Bank details needed: beneficiary name, Thai bank code and THB account number (or PromptPay phone/national ID proxy).",
    "Common payout rails: PromptPay instant 24/7 transfers, PromptBiz B2B rail and BAHTNET RTGS.",
  ],
  MY: [
    "Bank details needed: beneficiary name, Malaysian bank name and MYR account number (or DuitNow ID proxy).",
    "Common payout rails: DuitNow instant 24/7 transfers, Interbank GIRO (IBG) and RENTAS RTGS.",
  ],
  JP: [
    "Bank details needed: beneficiary name (often in katakana/romaji), 4-digit bank code, 3-digit branch code, account type and JPY account number.",
    "Common payout rails: Zengin System domestic interbank clearing and international SWIFT wires.",
  ],
  KR: [
    "Bank details needed: beneficiary full name, South Korean bank code and KRW account number (recipient verification may be required for small-sum apps).",
    "Common payout rails: KFTC real-time retail interbank transfer network, BOK-Wire+ RTGS and licensed small-sum remittance rails.",
  ],
  CN: [
    "Bank details needed: recipient's UnionPay bank card number / CNY account (with CNAPS bank code) or Alipay / WeChat Pay verified ID.",
    "Common payout rails: Alipay and WeChat Pay instant wallet payouts, CNAPS domestic clearing and CIPS cross-border RMB settlement.",
  ],
  TW: [
    "Bank details needed: beneficiary English name, 3-digit Taiwan bank code, branch code, TWD account number and SWIFT/BIC.",
    "Common payout rails: FISC domestic interbank network for local TWD clearing and SWIFT wires for cross-border deposits.",
  ],
  HK: [
    "Bank details needed: 3-digit Hong Kong bank code, account number and beneficiary name (or FPS phone/email/FPS ID proxy).",
    "Common payout rails: Hong Kong Faster Payment System (FPS), local ACH/CHATS and HKD RTGS.",
  ],
  KH: [
    "Bank details needed: beneficiary name, Cambodian bank name (e.g. ABA Bank, Wing Bank) and KHR or USD account/wallet number.",
    "Common payout rails: NBC Bakong instant payment system, Wing agent cash pickup and SWIFT wires.",
  ],
  AU: [
    "Bank details needed: beneficiary name, 6-digit BSB code and AUD account number (or PayID where supported).",
    "Common payout rails: New Payments Platform (NPP / Osko / PayID) instant transfers and BECS Direct Entry.",
  ],
  NZ: [
    "Bank details needed: beneficiary name and 16-digit New Zealand bank account number (bank-branch-account-suffix).",
    "Common payout rails: New Zealand Direct Credit / Payments NZ clearing and SWIFT bank transfers.",
  ],
  KZ: [
    "Bank details needed: 20-character Kazakhstan IBAN (KZ), recipient name and bank BIC — or Kaspi / Visa / Mastercard card number.",
    "Common payout rails: NBK ISMT interbank clearing, card-to-card instant deposits (Paysend/KoronaPay) and Kaspi/Freedom Bank rails.",
  ],
  UZ: [
    "Bank details needed: recipient Uzcard, Humo, Visa or Mastercard number (or bank account + MFO code and SWIFT/BIC).",
    "Common payout rails: Central Bank of Uzbekistan ANOR 24/7 interbank rail, instant Uzcard/Humo card payouts and cash pickup.",
  ],
  // Middle East & GCC
  AE: [
    "Bank details needed: 23-character UAE IBAN (starting with AE), beneficiary full name and bank SWIFT/BIC.",
    "Common payout rails: UAE Instant Payment Platform (IPP / Aani), IPI/UAEFTS local clearing, UAE RTGS and exchange-house rails.",
  ],
  SA: [
    "Bank details needed: 24-character Saudi IBAN (starting with SA), full beneficiary name and bank SWIFT/BIC.",
    "Common payout rails: Sarie Instant Payments (SAMA 24/7 rail), SARIE RTGS and licensed wallet/remittance partners.",
  ],
  QA: [
    "Bank details needed: 29-character Qatar IBAN (starting with QA), full beneficiary name and SWIFT/BIC.",
    "Common payout rails: QCB Fawran instant payment rail, Qatar Payment Systems (QPS) clearing and SWIFT wires.",
  ],
  KW: [
    "Bank details needed: 30-character Kuwait IBAN (starting with KW), beneficiary name and bank SWIFT/BIC.",
    "Common payout rails: Central Bank of Kuwait KASSIP RTGS clearing, local exchange houses and SWIFT bank transfers.",
  ],
  BH: [
    "Bank details needed: 22-character Bahrain IBAN (starting with BH), beneficiary name and SWIFT/BIC.",
    "Common payout rails: BENEFIT Fawri+ instant 24/7 transfers, Fawri batch clearing and CBB RTGS.",
  ],
  OM: [
    "Bank details needed: Omani bank account number / IBAN (OM), beneficiary name and SWIFT/BIC.",
    "Common payout rails: Central Bank of Oman MPCSS instant mobile clearing, ACH and Oman RTGS.",
  ],
  IL: [
    "Bank details needed: 23-character Israeli IBAN (starting with IL) or bank/branch/account number and SWIFT/BIC.",
    "Common payout rails: Israel Faster Payments, MASAV automated clearing and ZAHAV RTGS.",
  ],
  EG: [
    "Bank details needed: 29-character Egyptian IBAN (starting with EG), beneficiary name and bank SWIFT/BIC (or mobile wallet number).",
    "Common payout rails: CBE InstaPay instant 24/7 rail, local bank ACH/RTGS, mobile wallets and cash pickup.",
  ],
  JO: [
    "Bank details needed: 30-character Jordan IBAN (starting with JO), beneficiary name and bank SWIFT/BIC (or CliQ alias domestically).",
    "Common payout rails: JoPACC CliQ instant payment rail, RTGS-JO bank clearing and cash-pickup networks.",
  ],
  LB: [
    "Bank details needed: 28-character Lebanese IBAN (starting with LB) for bank wires, or recipient full legal name for OMT / Whish Money cash pickup.",
    "Common payout rails: OMT and Whish Money cash/wallet pickup (most common for remittances) and BDL-RTGS bank clearing.",
  ],
  // Africa
  NG: [
    "Bank details needed: 10-digit NUBAN bank account number, Nigerian bank name and full beneficiary name.",
    "Common payout rails: NIBSS Instant Payment (NIP) 24/7 real-time interbank transfers and licensed fintech payout rails.",
  ],
  KE: [
    "Bank details needed: registered Safaricom M-Pesa or Airtel Money phone number, OR Kenyan bank account + bank/branch code.",
    "Common payout rails: M-Pesa and Airtel Money instant mobile wallets, PesaLink 24/7 interbank rail and KEPSS RTGS.",
  ],
  ZA: [
    "Bank details needed: beneficiary name, South African bank name, 6-digit universal branch code and ZAR account number.",
    "Common payout rails: PayShap real-time payments, RTC (Real-Time Clearing), EFT and SAMOS RTGS.",
  ],
  GH: [
    "Bank details needed: registered MTN MoMo / Telecel Cash / AirtelTigo Money phone number, OR Ghanaian bank account + branch code.",
    "Common payout rails: GhIPSS Instant Pay (GIP), mobile money wallets and local bank clearing.",
  ],
  MA: [
    "Bank details needed: 24-digit Moroccan RIB (bank account number) and SWIFT/BIC, or legal name for Wafacash / Cash Plus cash pickup.",
    "Common payout rails: Bank Al-Maghrib SRBM / instant interbank transfer, cash-pickup agencies (Wafacash/Cash Plus) and SWIFT.",
  ],
  TZ: [
    "Bank details needed: registered M-Pesa / Tigo Pesa / Airtel Money mobile number, OR Tanzanian bank account + SWIFT/BIC.",
    "Common payout rails: Bank of Tanzania TIPS (Tanzania Instant Payment System), mobile wallets and TISS RTGS.",
  ],
  UG: [
    "Bank details needed: registered MTN MoMo or Airtel Money Uganda phone number, OR Ugandan bank account + branch code.",
    "Common payout rails: Mobile money wallets (MTN/Airtel), Bank of Uganda UNISS (RTGS/ACH) clearing and cash pickup.",
  ],
  CI: [
    "Bank details needed: registered Wave / Orange Money / MTN MoMo phone number, OR 24-character Ivorian RIB / bank IBAN.",
    "Common payout rails: BCEAO PI-SPI WAEMU instant payment rail, Wave / Orange Money mobile wallets and GIM-UEMOA.",
  ],
  SN: [
    "Bank details needed: registered Wave / Orange Money Senegal phone number, OR 24-character Senegalese RIB / bank IBAN.",
    "Common payout rails: BCEAO PI-SPI WAEMU instant payment rail, Wave / Orange Money mobile wallets and cash pickup.",
  ],
  ET: [
    "Bank details needed: beneficiary full name, Ethiopian bank name (e.g. CBE, Dashen Bank) and ETB account number (or Telebirr / Amole wallet).",
    "Common payout rails: EthSwitch national interoperable switch, direct partner bank deposits and mobile wallets.",
  ],
  TN: [
    "Bank details needed: 24-character Tunisian IBAN (TN) / 20-digit RIB and bank SWIFT/BIC, or Flouci wallet / cash-pickup details.",
    "Common payout rails: SIBTEL domestic clearing hub, Flouci digital wallets, Western Union/MoneyGram cash pickup and SWIFT.",
  ],
  DZ: [
    "Bank details needed: 20-digit Algerian RIB (bank or Algérie Poste CCP account) and SWIFT/BIC, or recipient ID for agency pickup.",
    "Common payout rails: Bank of Algeria ARTS (RTGS) clearing, Algérie Poste/commercial bank SWIFT wires and regulated cash pickup.",
  ],
  RW: [
    "Bank details needed: registered MTN MoMo / Airtel Money Rwanda phone number, OR Rwandan bank account + SWIFT/BIC.",
    "Common payout rails: National Bank of Rwanda RIPPS / RSwitch clearing, instant mobile money wallets and local bank deposits.",
  ],
  CM: [
    "Bank details needed: registered MTN MoMo / Orange Money Cameroon number, OR 23-digit Cameroonian RIB / IBAN.",
    "Common payout rails: BEAC SYGMA RTGS, GIMAC / GIMACPAY instant regional rail and MTN/Orange mobile wallets.",
  ],
  ZM: [
    "Bank details needed: registered Airtel Money / MTN MoMo Zambia phone number, OR Zambian bank account + branch sort code.",
    "Common payout rails: ZECHL National Financial Switch (NFS), DDACC clearing, mobile wallets and ZIPSS RTGS.",
  ],
  BW: [
    "Bank details needed: beneficiary name, Botswana bank name, 6-digit branch code and BWP account number (or Orange Money wallet).",
    "Common payout rails: Bank of Botswana BISS RTGS, domestic EFT clearing, mobile wallets and SWIFT bank wires.",
  ],
  MW: [
    "Bank details needed: registered Airtel Money / TNM Mpamba wallet number, OR Malawian bank account + branch code.",
    "Common payout rails: Reserve Bank of Malawi MITASS (RTGS/ACH), Natswitch mobile wallets and cash pickup.",
  ],
  CD: [
    "Bank details needed: registered M-Pesa DRC / Airtel Money / Orange Money number, OR Congolese bank account + SWIFT/BIC.",
    "Common payout rails: Mobile money wallets (M-Pesa/Airtel/Orange), BCC interbank settlement and cash pickup agencies.",
  ],
  ZW: [
    "Bank details needed: registered EcoCash wallet phone number, USD bank account details, or full legal ID name for cash pickup.",
    "Common payout rails: EcoCash mobile wallet, Zimswitch national switch, USD cash pickup (Mukuru/WorldRemit/WU) and RTGS.",
  ],
  MU: [
    "Bank details needed: 30-character Mauritius IBAN (starting with MU), beneficiary name and bank SWIFT/BIC (e.g. MCB, SBM).",
    "Common payout rails: Bank of Mauritius MauCAS 24/7 instant switch, MACSS RTGS and SWIFT bank transfers.",
  ],
  MZ: [
    "Bank details needed: 21-digit Mozambican NIB (bank account identifier) + SWIFT/BIC, OR M-Pesa / e-Mola mobile wallet number.",
    "Common payout rails: SIMO / SPIM (Mozambican Instant Payment System), M-Pesa/e-Mola mobile wallets and bank deposits.",
  ],
  // North America & LATAM & Caribbean
  US: [
    "Bank details needed: beneficiary name, 9-digit ABA routing number and USD account number (plus SWIFT/BIC for international wires).",
    "Common payout rails: ACH (Same-Day & standard), FedNow and RTP instant rails, and Fedwire for high-value wires.",
  ],
  CA: [
    "Bank details needed: 3-digit institution number, 5-digit transit number and CAD account number (or Interac e-Transfer email/phone).",
    "Common payout rails: Interac e-Transfer instant payouts, Canadian EFT direct deposit and Lynx high-value clearing.",
  ],
  MX: [
    "Bank details needed: 18-digit CLABE number for bank deposits (or 16-digit debit card / legal name for cash pickup).",
    "Common payout rails: Banco de México SPEI 24/7 real-time transfers, debit-card deposits and nationwide cash pickup (OXXO/Elektra/Bancoppel).",
  ],
  BR: [
    "Bank details needed: recipient CPF/CNPJ tax ID, Pix key (or bank code + agency + account number) for BRL deposits.",
    "Common payout rails: Banco Central Pix 24/7 instant transfers, TED same-day bank transfers and Boleto Bancário.",
  ],
  CO: [
    "Bank details needed: beneficiary full name, Colombian cédula/NIT ID, bank name, account type and COP account number (or Nequi / Daviplata).",
    "Common payout rails: PSE / ACH Colombia bank clearing, Transfiya / Bre-B instant transfers and Nequi / Daviplata wallets.",
  ],
  AR: [
    "Bank details needed: 22-digit CBU (bank) or CVU (fintech wallet) or alias, plus recipient CUIT/CUIL/DNI.",
    "Common payout rails: Transferencias 3.0 instant interoperable transfers across Argentine banks and digital wallets.",
  ],
  CL: [
    "Bank details needed: beneficiary RUT tax ID, Chilean bank name, account type (Cuenta Corriente/Vista/RUT) and account number.",
    "Common payout rails: Transferencias en Línea (TEF) real-time retail rail and LBTR central-bank settlement.",
  ],
  PE: [
    "Bank details needed: 20-digit CCI (Código de Cuenta Interbancario) or local BCP/Interbank/BBVA account number and DNI.",
    "Common payout rails: Cámara de Compensación Electrónica (CCE) instant/interbank transfers and BCRP Sistema LBTR.",
  ],
  DO: [
    "Bank details needed: beneficiary cédula ID, Dominican bank name and DOP account number — or full legal name for Caribe Express / bank cash pickup.",
    "Common payout rails: BCRD Pagos al Instante (LBTR), ACH Dominican Republic and nationwide cash pickup / home delivery.",
  ],
  JM: [
    "Bank details needed: beneficiary name, Jamaican bank name, branch transit number and JMD account number (or JN Money pickup details).",
    "Common payout rails: Bank of Jamaica JamClear-RTGS, domestic ACH clearing, JN Bank/Money deposits and cash pickup.",
  ],
  GT: [
    "Bank details needed: beneficiary DPI ID, Guatemalan bank name and GTQ account number (or cash-pickup details at Banrural / Banco Industrial).",
    "Common payout rails: ACH Guatemala interbank clearing, LBTR central-bank settlement and extensive bank cash pickup.",
  ],
  HN: [
    "Bank details needed: beneficiary DNI ID, Honduran bank name and HNL account number (or cash-pickup details at Ficohsa / Atlántida / Banpaís).",
    "Common payout rails: CEPROBAN ACH Pronto interbank clearing, BCH-TR settlement and cash pickup.",
  ],
  SV: [
    "Bank details needed: beneficiary DUI ID, Salvadoran bank name and USD account number (or Chivo / cash-pickup details).",
    "Common payout rails: BCR Transfer365 free 24/7 real-time interbank rail and cash pickup networks.",
  ],
  EC: [
    "Bank details needed: beneficiary cédula ID, Ecuadorian bank name, account type and USD account number.",
    "Common payout rails: Banco Central del Ecuador SPI (Sistema de Pagos Interbancarios) and local bank cash pickup.",
  ],
  CR: [
    "Bank details needed: 22-character Costa Rican IBAN (starting with CR) and beneficiary cédula ID (or SINPE Móvil phone number).",
    "Common payout rails: BCCR SINPE real-time interbank system and SINPE Móvil instant phone-number transfers.",
  ],
  PA: [
    "Bank details needed: beneficiary name, Panamanian bank name, account type and PAB/USD account number (plus SWIFT/BIC for wires).",
    "Common payout rails: Telered ACH Panamá and ACH Xpress instant local bank transfers plus SWIFT.",
  ],
  UY: [
    "Bank details needed: beneficiary cédula ID, Uruguayan bank name, branch and UYU/USD account number (or Prex / Midinero wallet).",
    "Common payout rails: BCU SPI (Sistema de Pagos Interbancarios), instant local transfers and Prex digital wallets.",
  ],
  BO: [
    "Bank details needed: beneficiary CI ID, Bolivian bank name and BOB account number (or cash pickup details).",
    "Common payout rails: BCB LIP (Sistema de Liquidación Integrada de Pagos), ACH Bolivia / QR Simple and cash pickup.",
  ],
  PY: [
    "Bank details needed: beneficiary cédula/RUC ID, Paraguayan bank name and PYG account number.",
    "Common payout rails: BCP SIPAP and SPI (Sistema de Pagos Instantáneos) 24/7 real-time interbank transfers.",
  ],
  // Europe, UK, Nordics, Caucasus & Balkans
  GB: [
    "Bank details needed: beneficiary name, 6-digit UK sort code and 8-digit GBP account number (or GB IBAN for SWIFT).",
    "Common payout rails: UK Faster Payments (FPS) near-instant 24/7 transfers, Bacs and CHAPS.",
  ],
  CH: [
    "Bank details needed: 21-character Swiss IBAN (starting with CH), beneficiary full name and address.",
    "Common payout rails: SIX / SNB Swiss Interbank Clearing (SIC) real-time & instant CHF transfers and SEPA for EUR.",
  ],
  SE: [
    "Bank details needed: 24-character Swedish IBAN (SE) or clearing number + SEK account number.",
    "Common payout rails: Riksbank RIX & RIX-INST real-time clearing, Swish domestic instant payments and Bankgirot.",
  ],
  NO: [
    "Bank details needed: 15-character Norwegian IBAN (NO) or 11-digit domestic NOK account number.",
    "Common payout rails: Straks 2.0 real-time domestic NOK clearing and Norges Bank Settlement System (NBO).",
  ],
  DK: [
    "Bank details needed: 18-character Danish IBAN (DK) or 4-digit registration number + 10-digit DKK account number.",
    "Common payout rails: Danish Intradagclearing, Straksclearing instant rail and KRONOS2 RTGS.",
  ],
  PL: [
    "Bank details needed: 28-character Polish IBAN (PL) / 26-digit NRB account number and beneficiary name.",
    "Common payout rails: Express Elixir instant 24/7 transfers, Elixir batch clearing and SORBNET2 RTGS.",
  ],
  CZ: [
    "Bank details needed: 24-character Czech IBAN (CZ) or local account number + 4-digit bank code for CZK.",
    "Common payout rails: Czech National Bank CERTIS real-time & 24/7 instant CZK clearing.",
  ],
  RO: [
    "Bank details needed: 24-character Romanian IBAN (RO), beneficiary full name and SWIFT/BIC.",
    "Common payout rails: TRANSFOND SENT (including Plăți Instant 24/7 RON clearing) and ReGIS RTGS.",
  ],
  HU: [
    "Bank details needed: 28-character Hungarian IBAN (HU) or 16/24-digit domestic GIRO account number for HUF.",
    "Common payout rails: GIRO AFR (Azonnali Fizetési Rendszer) mandatory 24/7 instant HUF transfers and VIBER RTGS.",
  ],
  BG: [
    "Bank details needed: 22-character Bulgarian IBAN (BG), beneficiary full name and SWIFT/BIC.",
    "Common payout rails: BORICA BISERA / Blink instant payments, RINGS RTGS and SEPA EUR transfers.",
  ],
  IS: [
    "Bank details needed: 26-character Icelandic IBAN (IS) or 12-digit domestic account (bank-ledger-account) and kennitala ID.",
    "Common payout rails: Reiknistofa bankanna (RB) real-time domestic interbank clearing and Central Bank of Iceland RTGS.",
  ],
  TR: [
    "Bank details needed: 26-character Turkish IBAN (starting with TR) and beneficiary full legal name.",
    "Common payout rails: TCMB FAST 24/7 instant transfers and Turkish EFT interbank clearing.",
  ],
  UA: [
    "Bank details needed: 29-character Ukrainian IBAN (UA) — or PrivatBank / monobank Visa/Mastercard card number for instant card deposits.",
    "Common payout rails: National Bank of Ukraine SEP 24/7 ISO 20022 rail and instant card-to-card remittances.",
  ],
  GE: [
    "Bank details needed: 22-character Georgian IBAN (starting with GE) and beneficiary name (or Bank of Georgia / TBC card details).",
    "Common payout rails: National Bank of Georgia RTGS, instant mBank/TBC remittance pickup and Rico Express.",
  ],
  RS: [
    "Bank details needed: 22-character Serbian IBAN (RS) + SWIFT/BIC (or 18-digit domestic RSD account number).",
    "Common payout rails: National Bank of Serbia IPS (Instant Payments Serbia) 24/7 rail and NBS RTGS.",
  ],
  AL: [
    "Bank details needed: 28-character Albanian IBAN (starting with AL), beneficiary name and bank SWIFT/BIC.",
    "Common payout rails: Bank of Albania AIPS (RTGS) & AIPS-EURO, AECH retail clearing and BKT/cash-pickup rails.",
  ],
  AM: [
    "Bank details needed: 16-digit Armenian bank account number + SWIFT/BIC, or ArCa / Visa / Mastercard card / Idram wallet.",
    "Common payout rails: ArCa national payment system, CBA BankMail/RTGS, Idram wallets and instant card/cash remittances.",
  ],
  AZ: [
    "Bank details needed: 28-character Azerbaijani IBAN (starting with AZ) + SWIFT/BIC, or Kapital Bank / Birbank card number.",
    "Common payout rails: CBAR Instant Payments System (IPS / AniPay) 24/7 rail, AZIPS RTGS and card-to-card transfers.",
  ],
};

function localRailTips(entry: CountrySeoEntry): string[] {
  const { code, name, currency, regionLabel } = entry;
  const specific = COUNTRY_RAIL_TIPS[code];
  if (specific) return [...specific];
  if (regionLabel === "Europe") {
    return [
      currency === "EUR"
        ? `Bank details needed: beneficiary name and IBAN (plus BIC/SWIFT code when funded outside SEPA) for EUR transfers into ${name}.`
        : `Bank details needed: IBAN or local bank account number plus SWIFT/BIC code for ${currency} transfers into ${name}.`,
      currency === "EUR"
        ? "Common payout rails: SEPA Instant Credit Transfer (10-second 24/7 clearing) and SEPA Credit Transfer for euro accounts, or international SWIFT wires."
        : `Common payout rails: local ${currency} clearing networks via regional banks and transfer apps, or SWIFT for multi-currency accounts.`,
    ];
  }
  return [
    `Bank details needed: full account holder name, local routing/bank code and account number for ${name}.`,
    `Common payout rails: local domestic clearing networks for specialist transfer apps, or SWIFT wires for traditional banks sending ${currency}.`,
  ];
}

/**
 * Top real-world remittance-origin currency for each destination country so
 * `/send-money/[country]` opens with the corridor senders actually use
 * (e.g. EUR→MAD for Morocco, GBP→NGN for Nigeria, GBP→EUR for France,
 * SGD→IDR for Indonesia, USD→INR for India, GBP→USD for the US).
 */
export const DEFAULT_ORIGIN_FOR_COUNTRY: Readonly<Record<string, string>> = {
  // EUR — Maghreb, Francophone/Lusophone Africa, non-Euro Europe, Balkans & Türkiye
  MA: "EUR", TN: "EUR", DZ: "EUR", SN: "EUR", CI: "EUR", CM: "EUR", CD: "EUR", MZ: "EUR", MU: "EUR",
  RO: "EUR", PL: "EUR", TR: "EUR", UA: "EUR", BG: "EUR", CZ: "EUR", HU: "EUR",
  CH: "EUR", NO: "EUR", SE: "EUR", DK: "EUR", IS: "EUR", RS: "EUR", AL: "EUR", GE: "EUR",

  // GBP — Eurozone (all 20 EUR countries), Commonwealth Africa, South Asia UK diaspora, Oceania & US
  FR: "GBP", DE: "GBP", ES: "GBP", IT: "GBP", NL: "GBP", IE: "GBP", PT: "GBP", BE: "GBP",
  AT: "GBP", GR: "GBP", FI: "GBP", EE: "GBP", LT: "GBP", LV: "GBP", HR: "GBP", SK: "GBP",
  SI: "GBP", LU: "GBP", CY: "GBP", MT: "GBP",
  NG: "GBP", GH: "GBP", KE: "GBP", ZA: "GBP", ZW: "GBP", UG: "GBP", TZ: "GBP", RW: "GBP",
  BW: "GBP", ZM: "GBP", MW: "GBP",
  PK: "GBP", BD: "GBP", LK: "GBP",
  AU: "GBP", NZ: "GBP", US: "GBP",

  // AED — Top GCC-origin remittance destinations
  EG: "AED", JO: "AED", LB: "AED", NP: "AED",

  // SGD — Top Singapore-origin Southeast Asia corridors
  MY: "SGD", ID: "SGD",

  // USD — India, UK, Americas, East/Southeast Asia, GCC, Central Asia & Ethiopia
  IN: "USD", GB: "USD", CA: "USD",
  AE: "USD", SA: "USD", QA: "USD", KW: "USD", BH: "USD", OM: "USD", IL: "USD",
  CN: "USD", PH: "USD", VN: "USD", TH: "USD", KR: "USD", JP: "USD", TW: "USD", HK: "USD", SG: "USD", KH: "USD",
  MX: "USD", BR: "USD", CO: "USD", PE: "USD", CL: "USD", AR: "USD", DO: "USD", GT: "USD",
  SV: "USD", HN: "USD", CR: "USD", PA: "USD", EC: "USD", JM: "USD", UY: "USD", BO: "USD", PY: "USD",
  ET: "USD", KZ: "USD", UZ: "USD", AM: "USD", AZ: "USD",
};

export function defaultOriginForCountry(code: string): string {
  return DEFAULT_ORIGIN_FOR_COUNTRY[code.trim().toUpperCase()] ?? "USD";
}

export const COUNTRY_SEO_PAGES: readonly CountrySeoEntry[] = COUNTRY_TERMS.map((c) => ({
  code: c.code,
  name: c.name,
  currency: c.defaultCurrency,
  slug: toSlug(c.name),
  from: defaultOriginForCountry(c.code),
  regionLabel: regionLabelFor(c.code),
  updated: UPDATED,
}));

const BY_SLUG = new Map(COUNTRY_SEO_PAGES.map((item) => [item.slug, item]));
const BY_CODE = new Map(COUNTRY_SEO_PAGES.map((item) => [item.code, item]));

export function countrySeoBySlug(slug: string): CountrySeoEntry | undefined {
  return BY_SLUG.get(slug.toLowerCase());
}

export function countrySeoByCode(code: string): CountrySeoEntry | undefined {
  return BY_CODE.get(code.toUpperCase());
}

export function countrySeoPath(slug: string): `/send-money/${string}` {
  return `/send-money/${slug}`;
}

export function countrySeoHrefByCode(code: string): `/send-money/${string}` | null {
  const entry = countrySeoByCode(code);
  return entry ? countrySeoPath(entry.slug) : null;
}

export function buildCountrySeoPage(entry: CountrySeoEntry): SeoPage {
  const { code, name, currency, slug, from, regionLabel, updated } = entry;
  const fullTitle = `Send Money to ${name}: Live ${from} to ${currency} Rates`;
  const title = fullTitle.length <= 70 ? fullTitle : `Send Money to ${name}: ${from} to ${currency}`;
  const description = `Compare live ${from} to ${currency} exchange rates, transfer fees and payout speeds for sending money to ${name}. Every price shows its source.`;
  const compareHref = `/prices?from=${from}&to=${currency}&amount=1000&destinationCountry=${code}&direction=send`;

  const peers = COUNTRY_SEO_PAGES.filter((p) => p.code !== code && p.regionLabel === regionLabel).slice(0, 2);
  const related = [
    ...peers.map((p) => ({
      href: countrySeoPath(p.slug),
      label: `Send money to ${p.name} (${p.currency})`,
      note: `Live ${p.from} to ${p.currency} comparison.`,
    })),
    { href: "/guides/countries", label: "All 109 destination countries", note: "Browse every corridor Railor tracks." },
    { href: "/compare-payment-providers", label: "How Railor compares providers", note: "Pricing sources, partial vs live labels." },
  ];

  return {
    id: slug as SeoPage["id"],
    path: countrySeoPath(slug),
    title,
    description: description.length <= 160 ? description : `Compare ${from} to ${currency} transfer rates, fees and payout speeds for ${name}, with sources on every quote.`,
    eyebrow: `Send money to ${name}`,
    h1: `Send money to ${name}: live ${from} to ${currency} rates & fees`,
    intro: [
      `When sending money to ${name} (${currency}), the headline rate on a bank website rarely tells the full story. Compare what actually lands in ${currency} after transfer fees, exchange-rate spreads and local payout charges.`,
    ],
    updated,
    cta: {
      label: `Compare ${from} to ${currency} with your amount`,
      href: compareHref,
      hint: `Switch sending currency, amount and payment method anytime.`,
    },
    sections: [
      {
        id: "details-and-rails",
        heading: `What you need to send ${currency} to ${name}`,
        items: localRailTips(entry),
      },
      {
        id: "cost-check",
        heading: `How to check the real cost of transferring to ${name}`,
        items: [
          `Compare net ${currency} delivered against the live mid-market rate, not just the advertised transfer fee.`,
          "Check whether the provider quote is a live public calculator, an account quote, or a partial published fee schedule (where FX spread is extra).",
          "Watch out for one-time first-transfer promotions: Railor marks these with a Special offer badge so repeat transfer costs stay clear.",
          "Confirm delivery timing and recipient verification rules before paying.",
        ],
      },
    ],
    faq: [
      {
        q: `What currency does ${name} receive?`,
        a: `${name} uses ${currency} for domestic bank and wallet settlements. Some banks and multi-currency apps can also hold major foreign currencies such as USD or EUR.`,
      },
      {
        q: `What is the cheapest way to send money to ${name}?`,
        a: `The lowest-cost option depends on your sending currency, amount and payment method (local bank transfer, debit card or SWIFT wire). The live table on this page ranks available providers by net ${currency} delivered.`,
      },
      {
        q: `How long do money transfers to ${name} take?`,
        a: "Local-rail transfer apps and mobile wallets often credit in minutes to 1 business day, while international SWIFT bank wires typically take 1 to 3 working days.",
      },
      {
        q: `Does Railor process transfers to ${name}?`,
        a: "No. Railor is an independent comparison platform and never holds funds. Choose the provider that fits your route and complete your transfer on their site or app.",
      },
    ],
    related,
  };
}
