/**
 * Who a payment audit is about: the provider that paid out (from the payout
 * report) and the bank that credited it (from the statement), read from the
 * file name and the words in the file. Also what the same payouts would have
 * paid through other providers at today's prices.
 */

export interface AuditParty { slug: string; name: string }

/** Payout providers, most specific names first (a "Wise" match must not hide "Wise Business"). */
const PROVIDERS: Array<AuditParty & { words: RegExp }> = [
  { slug: "skydo", name: "Skydo", words: /\bskydo\b/i },
  { slug: "wise", name: "Wise", words: /\bwise\b|\btransferwise\b/i },
  { slug: "payoneer", name: "Payoneer", words: /\bpayoneer\b/i },
  { slug: "paypal", name: "PayPal", words: /\bpaypal\b/i },
  { slug: "xflow", name: "Xflow", words: /\bxflow\b/i },
  { slug: "razorpay", name: "Razorpay", words: /\brazorpay\b/i },
  { slug: "airwallex", name: "Airwallex", words: /\bairwallex\b/i },
  { slug: "stripe", name: "Stripe", words: /\bstripe\b/i },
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

/** Indian banks that send statements as PDFs, by the names and IFSC prefixes printed on them. */
const BANKS: Array<AuditParty & { words: RegExp }> = [
  { slug: "hdfc-bank", name: "HDFC Bank", words: /\bhdfc\s?bank\b|\bHDFC0\d{6}\b/i },
  { slug: "icici-bank", name: "ICICI Bank", words: /\bicici\s?bank\b|\bICIC0\d{6}\b/i },
  { slug: "state-bank-of-india", name: "State Bank of India", words: /\bstate bank of india\b|\bSBIN0\d{6}\b/i },
  { slug: "axis-bank", name: "Axis Bank", words: /\baxis\s?bank\b|\bUTIB0\d{6}\b/i },
  { slug: "kotak-mahindra-bank", name: "Kotak Mahindra Bank", words: /\bkotak\b|\bKKBK0\d{6}\b/i },
  { slug: "idfc-first-bank", name: "IDFC FIRST Bank", words: /\bidfc\s?first\b|\bIDFB0\d{6}\b/i },
  { slug: "yes-bank", name: "YES Bank", words: /\byes\s?bank\b|\bYESB0\d{6}\b/i },
  { slug: "indusind-bank", name: "IndusInd Bank", words: /\bindusind\b|\bINDB0\d{6}\b/i },
  { slug: "federal-bank", name: "Federal Bank", words: /\bfederal\s?bank\b|\bFDRL0\d{6}\b/i },
  { slug: "canara-bank", name: "Canara Bank", words: /\bcanara\s?bank\b|\bCNRB0\d{6}\b/i },
  { slug: "bank-of-baroda", name: "Bank of Baroda", words: /\bbank of baroda\b|\bBARB0[A-Z0-9]{6}\b/i },
  { slug: "punjab-national-bank", name: "Punjab National Bank", words: /\bpunjab national bank\b|\bPUNB0\d{6}\b/i },
  { slug: "au-small-finance-bank", name: "AU Small Finance Bank", words: /\bau small finance\b|\bAUBL0\d{6}\b/i },
  { slug: "rbl-bank", name: "RBL Bank", words: /\brbl\s?bank\b|\bRATN0[A-Z0-9]{6}\b/i },
];

export const AUDIT_PROVIDERS: readonly AuditParty[] = PROVIDERS.map(({ slug, name }) => ({ slug, name }));

/**
 * The provider a payout report comes from. The file name and the report's own
 * title are the strongest signals; otherwise the provider named most often wins.
 */
export function detectProvider(fileName: string, text: string): AuditParty | null {
  const name = PROVIDERS.find((provider) => provider.words.test(fileName.replace(/[_\-.]+/g, " ")));
  if (name) return { slug: name.slug, name: name.name };
  return mostMentioned(PROVIDERS, text);
}

/**
 * The bank a statement is from. A statement names its own bank in the title and
 * in its IFSC; narrations name other banks too, so the most-named bank wins.
 */
export function detectBank(fileName: string, text: string): AuditParty | null {
  const name = BANKS.find((bank) => bank.words.test(fileName.replace(/[_\-.]+/g, " ")));
  if (name) return { slug: name.slug, name: name.name };
  return mostMentioned(BANKS, text);
}

function mostMentioned(parties: Array<AuditParty & { words: RegExp }>, text: string): AuditParty | null {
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
