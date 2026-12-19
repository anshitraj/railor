/**
 * Who a payment audit is about: the provider that paid out (from the payout
 * report) and the bank that credited it (from the statement), read from the
 * file name and the words in the file. Also what the same payouts would have
 * paid through other providers at today's prices.
 */

import { CURRENCY_HOME_COUNTRY, countryMatchesCurrency } from "./price-destination";

export interface AuditParty { slug: string; name: string }

interface AuditPartyRule extends AuditParty {
  words: RegExp;
  /** Optional looser matcher for short file names (e.g. "remote-payouts.csv", "ing_statement.pdf"). */
  fileWords?: RegExp;
  /** Home ISO 3166-1 alpha-2 country code for bank statements. */
  country?: string;
}

/** Payout providers (global transfer apps, EORs, MoRs, and regional receiving platforms), most specific names first. */
const PROVIDERS: AuditPartyRule[] = [
  { slug: "wise", name: "Wise", words: /\bwise\b|\btransferwise\b/i },
  { slug: "payoneer", name: "Payoneer", words: /\bpayoneer\b/i },
  { slug: "airwallex", name: "Airwallex", words: /\bairwallex\b/i },
  { slug: "revolut", name: "Revolut", words: /\brevolut\b/i },
  { slug: "mercury", name: "Mercury", words: /\bmercury\b/i },
  { slug: "stripe", name: "Stripe", words: /\bstripe\b/i },
  { slug: "paypal", name: "PayPal", words: /\bpaypal\b/i },
  // Global EOR & contractor payroll
  { slug: "deel", name: "Deel", words: /\bdeel\b/i },
  {
    slug: "remote",
    name: "Remote",
    words: /\bremote\.com\b|\bremote\s+(?:com|payroll|payouts?|payments?|technologies?|technology|global|inc|b\.?v\.?|ltd|statement|invoice|contractor|eor|report)\b/i,
    fileWords: /\bremote\b/i,
  },
  { slug: "oyster", name: "Oyster", words: /\boyster(?:\s?hr)?\b/i },
  { slug: "multiplier", name: "Multiplier", words: /\bmultiplier\b|\busemultiplier\b/i },
  // Merchants of Record
  { slug: "paddle", name: "Paddle", words: /\bpaddle(?:\.com)?\b/i },
  { slug: "creem", name: "Creem", words: /\bcreem(?:\.io)?\b/i },
  { slug: "dodo-payments", name: "Dodo Payments", words: /\bdodo\s?payments?\b/i },
  { slug: "polar", name: "Polar", words: /\bpolar(?:\.sh)?\b/i },
  // Global & regional receiving accounts (LATAM, Africa, MENA, South Asia)
  { slug: "higlobe", name: "Higlobe", words: /\bhiglobe\b/i },
  { slug: "husky", name: "Husky", words: /\bhusky\b/i },
  { slug: "raenest", name: "Raenest", words: /\braenest\b|\bgeegpay\b/i },
  { slug: "grey", name: "Grey", words: /\bgrey(?:\.co|\s?finance)?\b/i },
  { slug: "cleva", name: "Cleva", words: /\bcleva\b|\bgetcleva\b/i },
  { slug: "elevate-pay", name: "Elevate Pay", words: /\belevate\s?pay\b/i },
  { slug: "arq", name: "ARQ", words: /\barq\b|\barqfinance\b|\bdolarapp\b/i },
  // India export & receiving platforms
  { slug: "skydo", name: "Skydo", words: /\bskydo\b/i },
  { slug: "xflow", name: "Xflow", words: /\bxflow\b/i },
  { slug: "razorpay", name: "Razorpay", words: /\brazorpay\b/i },
  { slug: "infinity", name: "Infinity", words: /\binfinity\s?(?:app|payments?)?\b/i },
  { slug: "briskpe", name: "BRISKPE", words: /\bbriskpe\b/i },
  { slug: "dashx", name: "DashX", words: /\bdashx\b/i },
  { slug: "zendt", name: "Zendt", words: /\bzendt\b/i },
  { slug: "mulya", name: "Mulya", words: /\bmulya\b/i },
  { slug: "payglocal", name: "PayGlocal", words: /\bpayglocal\b/i },
  { slug: "eximpe", name: "EximPe", words: /\beximpe\b/i },
  { slug: "winvesta", name: "Winvesta", words: /\bwinvesta\b/i },
  { slug: "refrens", name: "Refrens", words: /\brefrens\b/i },
  { slug: "toucan-payments", name: "Toucan Payments", words: /\btoucan\b/i },
];

/** Banks whose statements are audited, matched by bank name (and IFSC prefix for Indian banks). */
const BANKS: AuditPartyRule[] = [
  // India
  { slug: "hdfc-bank", name: "HDFC Bank", country: "IN", words: /\bhdfc\s?bank\b|\bHDFC0\d{6}\b/i },
  { slug: "icici-bank", name: "ICICI Bank", country: "IN", words: /\bicici\s?bank\b|\bICIC0\d{6}\b/i },
  { slug: "state-bank-of-india", name: "State Bank of India", country: "IN", words: /\bstate bank of india\b|\bSBIN0\d{6}\b/i },
  { slug: "axis-bank", name: "Axis Bank", country: "IN", words: /\baxis\s?bank\b|\bUTIB0\d{6}\b/i },
  { slug: "kotak-mahindra-bank", name: "Kotak Mahindra Bank", country: "IN", words: /\bkotak\b|\bKKBK0\d{6}\b/i },
  { slug: "idfc-first-bank", name: "IDFC FIRST Bank", country: "IN", words: /\bidfc\s?first\b|\bIDFB0\d{6}\b/i },
  { slug: "yes-bank", name: "YES Bank", country: "IN", words: /\byes\s?bank\b|\bYESB0\d{6}\b/i },
  { slug: "indusind-bank", name: "IndusInd Bank", country: "IN", words: /\bindusind\b|\bINDB0\d{6}\b/i },
  { slug: "federal-bank", name: "Federal Bank", country: "IN", words: /\bfederal\s?bank\b|\bFDRL0\d{6}\b/i },
  { slug: "canara-bank", name: "Canara Bank", country: "IN", words: /\bcanara\s?bank\b|\bCNRB0\d{6}\b/i },
  { slug: "bank-of-baroda", name: "Bank of Baroda", country: "IN", words: /\bbank of baroda\b|\bBARB0[A-Z0-9]{6}\b/i },
  { slug: "punjab-national-bank", name: "Punjab National Bank", country: "IN", words: /\bpunjab national bank\b|\bPUNB0\d{6}\b/i },
  { slug: "au-small-finance-bank", name: "AU Small Finance Bank", country: "IN", words: /\bau small finance\b|\bAUBL0\d{6}\b/i },
  { slug: "rbl-bank", name: "RBL Bank", country: "IN", words: /\brbl\s?bank\b|\bRATN0[A-Z0-9]{6}\b/i },
  // United States
  { slug: "chase", name: "Chase", country: "US", words: /\bjpmorgan\s+chase\b|\bchase\s+bank\b|\bchase\b/i },
  { slug: "bank-of-america", name: "Bank of America", country: "US", words: /\bbank\s+of\s+america\b|\bbofa\b/i },
  { slug: "wells-fargo", name: "Wells Fargo", country: "US", words: /\bwells\s+fargo\b/i },
  { slug: "citibank", name: "Citibank", country: "US", words: /\bcitibank\b|\bciti\s+bank\b/i },
  { slug: "mercury", name: "Mercury", country: "US", words: /\bmercury\b/i },
  { slug: "brex", name: "Brex", country: "US", words: /\bbrex\b/i },
  // United Kingdom
  { slug: "barclays", name: "Barclays", country: "GB", words: /\bbarclays\b/i },
  { slug: "hsbc-uk", name: "HSBC UK", country: "GB", words: /\bhsbc(?:\s+uk)?\b/i },
  { slug: "lloyds", name: "Lloyds", country: "GB", words: /\blloyds(?:\s+bank)?\b/i },
  { slug: "monzo", name: "Monzo", country: "GB", words: /\bmonzo\b/i },
  { slug: "starling", name: "Starling", country: "GB", words: /\bstarling(?:\s+bank)?\b/i },
  // European Union
  { slug: "deutsche-bank", name: "Deutsche Bank", country: "DE", words: /\bdeutsche\s+bank\b/i },
  {
    slug: "ing",
    name: "ING",
    country: "NL",
    words: /\bing\s+(?:bank|n\.?v\.?|groep|belgium|deutschland|direct|business|statement|account)\b|\bing[\s-]+diba\b/i,
    fileWords: /\bing\b/i,
  },
  { slug: "n26", name: "N26", country: "DE", words: /\bn26\b/i },
  { slug: "bnp-paribas", name: "BNP Paribas", country: "FR", words: /\bbnp\s+paribas\b/i },
  { slug: "santander", name: "Santander", country: "ES", words: /\bsantander\b/i },
  // Canada
  { slug: "rbc", name: "RBC", country: "CA", words: /\broyal\s+bank\s+of\s+canada\b|\brbc\s+royal\s+bank\b|\brbc\b/i },
  {
    slug: "td-canada-trust",
    name: "TD Canada Trust",
    country: "CA",
    words: /\btd\s+canada\s+trust\b|\btoronto[\s-]+dominion\b|\btd\s+bank\b/i,
    fileWords: /\btd\b/i,
  },
  // Australia
  { slug: "commbank", name: "CommBank", country: "AU", words: /\bcommbank\b|\bcommonwealth\s+bank\b/i },
  { slug: "anz", name: "ANZ", country: "AU", words: /\banz\s+bank\b|\baustralia\s+and\s+new\s+zealand\s+banking\b|\banz\b/i },
  // Singapore
  { slug: "dbs", name: "DBS", country: "SG", words: /\bdbs\s+bank\b|\bdevelopment\s+bank\s+of\s+singapore\b|\bdbs\b/i },
  { slug: "ocbc", name: "OCBC", country: "SG", words: /\bocbc\b|\boversea[\s-]+chinese\s+banking\b/i },
  { slug: "uob", name: "UOB", country: "SG", words: /\buob\b|\bunited\s+overseas\s+bank\b/i },
  // United Arab Emirates
  { slug: "emirates-nbd", name: "Emirates NBD", country: "AE", words: /\bemirates\s+nbd\b|\benbd\b/i },
  { slug: "adcb", name: "ADCB", country: "AE", words: /\badcb\b|\babu\s+dhabi\s+commercial\s+bank\b/i },
  {
    slug: "first-abu-dhabi-bank",
    name: "First Abu Dhabi Bank",
    country: "AE",
    words: /\bfirst\s+abu\s+dhabi\s+bank\b|\bfab\s+bank\b/i,
    fileWords: /\bfirst\s+abu\s+dhabi\b|\bfab\b/i,
  },
  // Brazil
  { slug: "nubank", name: "Nubank", country: "BR", words: /\bnubank\b|\bnu\s+pagamentos\b/i },
  { slug: "itau", name: "Itaú", country: "BR", words: /\bita[uú](?![a-z0-9\u00C0-\u024F])/i },
  { slug: "bradesco", name: "Bradesco", country: "BR", words: /\bbradesco\b|\bbanco\s+bradesco\b/i },
  // Mexico
  { slug: "bbva-mexico", name: "BBVA México", country: "MX", words: /\bbbva(?:\s+m[eé]xico|\s+bancomer)?\b/i },
  { slug: "banorte", name: "Banorte", country: "MX", words: /\bbanorte\b|\bbanco\s+mercantil\s+del\s+norte\b/i },
  // Philippines
  { slug: "bdo-unibank", name: "BDO", country: "PH", words: /\bbdo(?:\s+unibank)?\b|\bbanco\s+de\s+oro\b/i },
  { slug: "bpi-ph", name: "BPI", country: "PH", words: /\bbpi\b|\bbank\s+of\s+the\s+philippine\s+islands\b/i },
  { slug: "unionbank-ph", name: "UnionBank", country: "PH", words: /\bunion\s?bank(?:\s+of\s+the\s+philippines)?\b/i },
  // Nigeria
  { slug: "gtbank", name: "GTBank", country: "NG", words: /\bgtbank\b|\bgtco\b|\bguaranty\s+trust\s+bank\b/i },
  { slug: "access-bank", name: "Access Bank", country: "NG", words: /\baccess\s+bank\b/i },
  { slug: "zenith-bank", name: "Zenith Bank", country: "NG", words: /\bzenith\s+bank\b/i },
];

const BANK_COUNTRY = new Map<string, string>(
  BANKS.filter((bank): bank is AuditPartyRule & { country: string } => Boolean(bank.country))
    .map((bank) => [bank.slug, bank.country]),
);

export const AUDIT_PROVIDERS: readonly AuditParty[] = PROVIDERS.map(({ slug, name }) => ({ slug, name }));

export function bankCountry(slug: string | null | undefined): string | null {
  if (!slug) return null;
  return BANK_COUNTRY.get(slug.toLowerCase()) ?? null;
}

/**
 * Receiving context for `/api/prices` when auditing payouts in `destination`.
 * Prefers the workspace or detected bank country when it uses `destination`
 * (e.g. a French org or BNP Paribas statement receiving EUR -> FR), then
 * `CURRENCY_HOME_COUNTRY` (e.g. EUR -> DE, GBP -> GB, PHP -> PH, INR -> IN),
 * then `orgCountry` as a fallback for unmapped currencies.
 */
export function auditPriceContext(
  destination: string,
  options?: { orgCountry?: string | null; bankSlug?: string | null },
): Record<string, string> {
  const currency = destination.trim().toUpperCase();
  const org = options?.orgCountry?.trim().toUpperCase() ?? null;
  const validOrg = org && /^[A-Z]{2}$/.test(org) ? org : null;
  const bankCty = bankCountry(options?.bankSlug);
  const home = CURRENCY_HOME_COUNTRY[currency] ?? null;

  const inferredCountry =
    (validOrg && countryMatchesCurrency(validOrg, currency) ? validOrg : null)
    ?? (bankCty && countryMatchesCurrency(bankCty, currency) ? bankCty : null)
    ?? home
    ?? validOrg;

  if (!inferredCountry) return {};
  return {
    profile: "business",
    direction: "receive",
    purpose: "services",
    paymentMethod: "local_bank",
    country: inferredCountry,
  };
}

/**
 * The provider a payout report comes from. The file name and the report's own
 * title are the strongest signals; otherwise the provider named most often wins.
 */
export function detectProvider(fileName: string, text: string): AuditParty | null {
  const normalizedName = fileName.replace(/[_\-.]+/g, " ");
  const name = PROVIDERS.find((provider) => (provider.fileWords ?? provider.words).test(normalizedName));
  if (name) return { slug: name.slug, name: name.name };
  return mostMentioned(PROVIDERS, text);
}

/**
 * The bank a statement is from. A statement names its own bank in the title and
 * header (and IFSC on Indian statements); narrations name other banks too, so
 * the most-named bank wins.
 */
export function detectBank(fileName: string, text: string): AuditParty | null {
  const normalizedName = fileName.replace(/[_\-.]+/g, " ");
  const name = BANKS.find((bank) => (bank.fileWords ?? bank.words).test(normalizedName));
  if (name) return { slug: name.slug, name: name.name };
  return mostMentioned(BANKS, text);
}

function mostMentioned(parties: AuditPartyRule[], text: string): AuditParty | null {
  let best: AuditParty | null = null;
  let bestCount = 0;
  for (const party of parties) {
    const count = text.match(new RegExp(party.words.source, "gi"))?.length ?? 0;
    if (count > bestCount) { best = { slug: party.slug, name: party.name }; bestCount = count; }
  }
  return best;
}

/** The words of a table, for detection: the header and the first rows are enough. */
export function tableText(table: string[][], limit = 60): string {
  return table.slice(0, limit).map((row) => row.join(" ")).join("\n");
}

/** The price-check row fields this comparison reads. */
export interface QuoteRow {
  providerSlug: string;
  providerName: string;
  recipientAmount: number | null;
  partial: boolean;
  costComplete?: boolean;
  side?: "payer" | "recipient";
  basis: string;
  product?: { id: string; label: string };
  profileAssessment?: { status: string };
}

export interface ProviderSaving {
  slug: string;
  name: string;
  product: string | null;
  /** Received per 1 unit of the source currency today. */
  rate: number;
  /** What the same payouts would have paid through this provider, minus what the used provider paid (destination currency). */
  difference: number;
  /** Complete, comparable price (not an FX-only or eligibility-unconfirmed figure). */
  complete: boolean;
}

export interface SavingsView {
  /** The provider the payouts came through, at today's price; null when it has no price for this route. */
  used: ProviderSaving | null;
  /** Other providers, most received first. */
  others: ProviderSaving[];
  /** The source amount the quotes are for. */
  quoteAmount: number;
}

const providerKey = (slug: string) => slug.replace(/^market:/, "").toLowerCase();

/**
 * Today's prices applied to the audited payouts. For a provider at rate r_used
 * (received per unit sent), the payouts in the report needed reported ÷ r_used
 * of the source currency; another provider at r would have paid reported × r ÷ r_used.
 *
 * Rows on the receiving side are what a business holds (Skydo, Wise Business,
 * Xflow…), so they are compared first; a payer-side price (the client sends
 * with Wise) is used only when the provider has no receiving-side price.
 */
export function compareSavings(rows: QuoteRow[], amount: number, usedSlug: string | null, reportedTotal: number): SavingsView {
  const priced = rows.filter((row) => row.recipientAmount !== null && row.recipientAmount > 0 && row.basis !== "market_estimate" && row.profileAssessment?.status !== "not_supported");
  const best = new Map<string, QuoteRow>();
  for (const row of priced) {
    const key = providerKey(row.providerSlug);
    const current = best.get(key);
    if (!current || rank(row) < rank(current) || (rank(row) === rank(current) && row.recipientAmount! > current.recipientAmount!)) best.set(key, row);
  }
  const usedRow = usedSlug ? best.get(providerKey(usedSlug)) ?? null : null;
  const usedRate = usedRow ? usedRow.recipientAmount! / amount : null;
  const view = (row: QuoteRow): ProviderSaving => {
    const rate = row.recipientAmount! / amount;
    return {
      slug: providerKey(row.providerSlug),
      name: row.providerName.split(" · ")[0]!,
      product: row.product?.label ?? null,
      rate,
      difference: usedRate ? round2(reportedTotal * rate / usedRate - reportedTotal) : 0,
      complete: !row.partial && row.costComplete !== false,
    };
  };
  const others = [...best.values()]
    .filter((row) => row !== usedRow)
    .map(view)
    .sort((a, b) => Number(b.complete) - Number(a.complete) || b.rate - a.rate);
  return { used: usedRow ? view(usedRow) : null, others, quoteAmount: amount };
}

/** Receiving-side, complete prices rank first. */
function rank(row: QuoteRow): number {
  const complete = !row.partial && row.costComplete !== false;
  return (row.side === "payer" ? 2 : 0) + (complete ? 0 : 1);
}

const round2 = (value: number) => Math.round(value * 100) / 100;

/** A quote size that reads naturally: two significant figures, at least 100. */
export function roundQuoteAmount(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 1000;
  const magnitude = 10 ** Math.max(1, Math.floor(Math.log10(value)) - 1);
  return Math.min(1_000_000, Math.max(100, Math.round(value / magnitude) * magnitude));
}
