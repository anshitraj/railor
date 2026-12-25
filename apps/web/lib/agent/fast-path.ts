import type { AnswerOption, WorkspaceProfile } from "./engine";
import { transferAmount } from "../transfer-amount";
import { corridorSearchContext } from "./global-corridors";

/**
 * Deterministic fast-path parser & live price-preview builder for Metabolic.
 *
 * Cuts Standard-mode latency from ~40s to ~4-7s by:
 *   1. Skipping the coordinator LLM planning round-trip (~3-7s saved) for
 *      clear fiat corridor & stablecoin off-ramp queries.
 *   2. Firing Railor pricing, guides, compliance alerts, fast Exa web search,
 *      and fast community search in ONE parallel fan-out (no multi-turn loop).
 *   3. Building verified live preview cards straight from Railor's compare_prices
 *      payload the moment DB pricing finishes (~1-2s), while web/Reddit & the
 *      editorial summary finish streaming.
 */

export type FastIntent =
  | {
      kind: "fiat";
      amount: number;
      from: string;
      to: string;
      country: string;
      destinationCountry?: string;
      profile: "business" | "freelancer" | "sole_proprietor" | "personal";
      direction: "send" | "receive";
      purpose: "services" | "goods" | "salary" | "personal";
      providers: string[];
      understanding: string;
      assumptions: string[];
      webQuery: string;
      communityQuery: string;
      guideQuery: string;
    }
  | {
      kind: "stablecoin";
      asset: "USDC" | "USDT";
      amount: number;
      network: string;
      destination: string;
      providers: string[];
      understanding: string;
      assumptions: string[];
      webQuery: string;
      communityQuery: string;
      guideQuery: string;
    };

const CURRENCIES = new Set([
  "USD", "INR", "GBP", "EUR", "AED", "CAD", "AUD", "SGD", "PHP", "MXN",
  "NGN", "BRL", "JPY", "CHF", "HKD", "THB", "IDR", "MYR", "PKR", "BDT",
  "KES", "ZAR", "NZD", "SAR", "QAR", "KWD", "OMR", "BHD", "TRY", "PLN",
  "SEK", "NOK", "DKK", "VND", "COP", "ARS", "CLP", "PEN", "CNY", "GHS", "EGP",
]);

const COUNTRY_CURRENCY: Array<[RegExp, { country: string; currency: string; name: string }]> = [
  [/\b(india|indian|inr|₹|rs\.?|rupees?)\b/i, { country: "IN", currency: "INR", name: "India" }],
  [/\b(united\s+states|u\.s\.a?\.?|usa|us\b|american|california|new\s+york|usd)\b/i, { country: "US", currency: "USD", name: "US" }],
  [/\b(united\s+kingdom|u\.k\.?|uk\b|britain|british|london|manchester|gbp|£)\b/i, { country: "GB", currency: "GBP", name: "UK" }],
  [/\b(europe|european|germany|berlin|france|paris|spain|madrid|italy|netherlands|ireland|portugal|lisbon|belgium|austria|finland|eu\b|eur|€)\b/i, { country: "DE", currency: "EUR", name: "EU" }],
  [/\b(japan|japanese|tokyo|osaka|jpy|yen|¥)\b/i, { country: "JP", currency: "JPY", name: "Japan" }],
  [/\b(uae|dubai|abu\s+dhabi|emirates|aed|dirhams?)\b/i, { country: "AE", currency: "AED", name: "UAE" }],
  [/\b(singapore|sgd)\b/i, { country: "SG", currency: "SGD", name: "Singapore" }],
  [/\b(malaysia|malaysian|kuala\s+lumpur|myr|ringgit)\b/i, { country: "MY", currency: "MYR", name: "Malaysia" }],
  [/\b(canada|canadian|toronto|vancouver|cad)\b/i, { country: "CA", currency: "CAD", name: "Canada" }],
  [/\b(australia|australian|sydney|melbourne|aud)\b/i, { country: "AU", currency: "AUD", name: "Australia" }],
  [/\b(new\s+zealand|auckland|nzd)\b/i, { country: "NZ", currency: "NZD", name: "New Zealand" }],
  [/\b(switzerland|swiss|zurich|geneva|chf|francs?)\b/i, { country: "CH", currency: "CHF", name: "Switzerland" }],
  [/\b(poland|polish|warsaw|pln|zloty|złoty)\b/i, { country: "PL", currency: "PLN", name: "Poland" }],
  [/\b(philippines|filipino|manila|php|pesos?)\b/i, { country: "PH", currency: "PHP", name: "Philippines" }],
  [/\b(nigeria|nigerian|lagos|abuja|ngn|naira)\b/i, { country: "NG", currency: "NGN", name: "Nigeria" }],
  [/\b(mexico|mexican|guadalajara|mxn)\b/i, { country: "MX", currency: "MXN", name: "Mexico" }],
  [/\b(kenya|kenyan|nairobi|kes)\b/i, { country: "KE", currency: "KES", name: "Kenya" }],
  [/\b(brazil|brazilian|s[ãa]o\s+paulo|brl|reais)\b/i, { country: "BR", currency: "BRL", name: "Brazil" }],
  [/\b(south\s+africa|johannesburg|cape\s+town|zar|rand)\b/i, { country: "ZA", currency: "ZAR", name: "South Africa" }],
  [/\b(pakistan|pakistani|karachi|lahore|pkr)\b/i, { country: "PK", currency: "PKR", name: "Pakistan" }],
  [/\b(bangladesh|dhaka|bdt)\b/i, { country: "BD", currency: "BDT", name: "Bangladesh" }],
  [/\b(hong\s+kong|hkd)\b/i, { country: "HK", currency: "HKD", name: "Hong Kong" }],
  [/\b(indonesia|jakarta|idr)\b/i, { country: "ID", currency: "IDR", name: "Indonesia" }],
  [/\b(thailand|bangkok|thb)\b/i, { country: "TH", currency: "THB", name: "Thailand" }],
  [/\b(vietnam|hanoi|vnd)\b/i, { country: "VN", currency: "VND", name: "Vietnam" }],
  [/\b(south\s+korea|korea|seoul|krw)\b/i, { country: "KR", currency: "KRW", name: "South Korea" }],
  [/\b(saudi|riyadh|sar)\b/i, { country: "SA", currency: "SAR", name: "Saudi Arabia" }],
  [/\b(colombia|bogota|cop)\b/i, { country: "CO", currency: "COP", name: "Colombia" }],
  [/\b(peru|lima|pen)\b/i, { country: "PE", currency: "PEN", name: "Peru" }],
  [/\b(china|chinese|shenzhen|shanghai|beijing|cny|rmb|yuan)\b/i, { country: "CN", currency: "CNY", name: "China" }],
  [/\b(ghana|ghanaian|accra|ghs|cedis?)\b/i, { country: "GH", currency: "GHS", name: "Ghana" }],
  [/\b(turkey|turkish|istanbul|ankara|try|lira)\b/i, { country: "TR", currency: "TRY", name: "Turkey" }],
  [/\b(egypt|egyptian|cairo|egp)\b/i, { country: "EG", currency: "EGP", name: "Egypt" }],
];

// A currency alone doesn't identify a euro-area bank. Preserve a named market.
function euroMarket(question: string) {
  const markets: [RegExp, string][] = [
    [/\b(germany|german|berlin)\b/i, "DE"], [/\b(france|french|paris)\b/i, "FR"],
    [/\b(spain|spanish|madrid)\b/i, "ES"], [/\b(italy|italian|rome)\b/i, "IT"],
    [/\b(netherlands|dutch|amsterdam)\b/i, "NL"], [/\b(ireland|irish|dublin)\b/i, "IE"],
    [/\b(portugal|portuguese|lisbon)\b/i, "PT"], [/\b(belgium|belgian|brussels)\b/i, "BE"],
    [/\b(austria|austrian|vienna)\b/i, "AT"], [/\b(finland|finnish|helsinki)\b/i, "FI"],
    [/\b(greece|greek|athens)\b/i, "GR"], [/\b(croatia|croatian|zagreb)\b/i, "HR"],
    [/\b(estonia|tallinn)\b/i, "EE"], [/\b(lithuania|vilnius)\b/i, "LT"],
    [/\b(latvia|riga)\b/i, "LV"], [/\b(slovenia|ljubljana)\b/i, "SI"],
    [/\b(slovakia|bratislava)\b/i, "SK"], [/\bcyprus\b/i, "CY"],
    [/\bmalta\b/i, "MT"], [/\bluxembourg\b/i, "LU"],
  ];
  const matches = markets.filter(([pattern]) => pattern.test(question));
  return matches.length === 1 ? matches[0]![1] : undefined;
}

const CURRENCY_TO_COUNTRY: Record<string, string> = {
  INR: "IN", USD: "US", GBP: "GB", EUR: "DE", JPY: "JP", AED: "AE", SGD: "SG",
  MYR: "MY", CAD: "CA", AUD: "AU", NZD: "NZ", CHF: "CH", PLN: "PL", PHP: "PH",
  NGN: "NG", MXN: "MX", KES: "KE", BRL: "BR", ZAR: "ZA", PKR: "PK", BDT: "BD",
  HKD: "HK", IDR: "ID", THB: "TH", VND: "VN", KRW: "KR", SAR: "SA", COP: "CO",
  PEN: "PE", CNY: "CN", GHS: "GH", TRY: "TR", EGP: "EG",
};

const KNOWN_PROVIDERS: Array<[RegExp, string]> = [
  [/\b(wise|transferwise)\b/i, "wise"],
  [/\bskydo\b/i, "skydo"],
  [/\bpayoneer\b/i, "payoneer"],
  [/\bxflow\b/i, "xflow"],
  [/\bdashx\b/i, "dashx"],
  [/\binfinity\b/i, "infinity"],
  [/\bzendt\b/i, "zendt"],
  [/\bremitly\b/i, "remitly"],
  [/\brevolut\b/i, "revolut"],
  [/\bpaypal\b/i, "paypal"],
  [/\bairwallex\b/i, "airwallex"],
  [/\batlantic\s*money\b/i, "atlantic-money"],
  [/\btransfergo\b/i, "transfergo"],
  [/\bpaysend\b/i, "paysend"],
  [/\btaptap\s*send\b/i, "taptap-send"],
  [/\bsendwave\b/i, "sendwave"],
  [/\blemfi\b/i, "lemfi"],
  [/\bnala\b/i, "nala"],
  [/\bsingx\b/i, "singx"],
  [/\bmoneymatch\b/i, "moneymatch"],
  [/\bsmiles\s*remit\b/i, "smiles-remit"],
  [/\bal\s*ansari\b/i, "al-ansari-exchange"],
  [/\bcareem\b/i, "careem-pay"],
  [/\bwalutomat\b/i, "walutomat"],
  [/\bflutterwave\b/i, "flutterwave"],
  [/\bworld\s*remit\b/i, "world-remit"],
  [/\balpian\b/i, "alpian"],
  [/\byuh\b/i, "yuh"],
  [/\bremitbee\b/i, "remitbee"],
  [/\borbitremit\b/i, "orbitremit"],
  [/\bmercury\b/i, "mercury"],
  [/\bbitso\b/i, "bitso"],
  [/\bkraken\b/i, "kraken"],
  [/\bcoinbase\b/i, "coinbase"],
  [/\bmulya\b/i, "mulya"],
  [/\bbriskpe\b/i, "briskpe"],
  [/\binstarem\b/i, "instarem"],
  [/\bofx\b/i, "ofx"],
  [/\bworldfirst\b/i, "worldfirst"],
  [/\bwestern\s*union\b/i, "western-union"],
  [/\bmoneygram\b/i, "moneygram"],
  [/\bxoom\b/i, "xoom"],
  [/\bria\b/i, "ria"],
  [/\bcoindcx\b/i, "coindcx"],
  [/\bwazirx\b/i, "wazirx"],
  [/\bgiottus\b/i, "giottus"],
  [/\bmudrex\b/i, "mudrex"],
  [/\bzebpay\b/i, "zebpay"],
  [/\brazorpay\b/i, "razorpay"],
  [/\bpayglocal\b/i, "payglocal"],
  [/\bpingpong\b/i, "pingpong"],
  [/\bwinvesta\b/i, "winvesta"],
  [/\bkarbon\b/i, "karbon"],
  [/\bhdfc\b/i, "hdfc-bank"],
  [/\bicici\b/i, "icici-bank"],
  [/\bsbi\b/i, "state-bank-of-india"],
];

export function extractProviders(text: string): string[] {
  const found: string[] = [];
  for (const [pattern, slug] of KNOWN_PROVIDERS) {
    if (pattern.test(text)) found.push(slug);
  }
  return found;
}

function isExchangeRateContext(text: string, matchStart: number, matchEnd: number): boolean {
  const after = text.slice(matchEnd, matchEnd + 24);
  if (/^\s*(?:per\s+(?:[A-Z]{3}|usd|eur|gbp|inr|sgd|cad|aud|dollar|euro|pound|rupee)|\/\s*[A-Z]{3})\b/i.test(after)) {
    return true;
  }
  const before = text.slice(Math.max(0, matchStart - 16), matchStart);
  if (/\b1\s+[A-Z]{3}\s*=\s*$/i.test(before)) return true;
  return false;
}

const CURRENCY_CODE_GROUP = "USD|INR|GBP|EUR|JPY|AED|CAD|AUD|SGD|MYR|CHF|PLN|PHP|MXN|NGN|BRL|KES|ZAR|PKR|HKD|NZD|IDR|THB|VND|KRW|SAR|COP|PEN|CNY|RMB|GHS|TRY|EGP|USDC|USDT|EURC";

export function extractAmounts(text: string): Array<{ amount: number; symbolCurrency: string | null }> {
  const found: Array<{ amount: number; symbolCurrency: string | null; start: number }> = [];
  const seenSpans: Array<[number, number]> = [];
  const overlaps = (start: number, end: number) => seenSpans.some(([s, e]) => start < e && end > s);

  const scale = (raw: number, unit?: string) => {
    const u = unit?.toLowerCase();
    if (u === "k") return raw * 1_000;
    if (u === "m") return raw * 1_000_000;
    if (u === "lakh" || u === "lakhs") return raw * 100_000;
    if (u === "crore" || u === "crores") return raw * 10_000_000;
    return raw;
  };

  // Symbol-prefixed amount: $1,700 / £2k / €5,000 / ₹2 lakh / ¥250,000 / HK$60,000 / ₩15,000,000 / ₱50,000
  for (const m of text.matchAll(/(HK\$|A\$|C\$|S\$|US\$|\$|£|€|₹|¥|₩|₱)\s*(\d(?:[\d,]*\d)?(?:\.\d+)?)\s*(k|m|lakh|lakhs|crore|crores)?\b/gi)) {
    const start = m.index ?? 0;
    const end = start + m[0].length;
    if (overlaps(start, end) || isExchangeRateContext(text, start, end)) continue;
    const amount = scale(Number(transferAmount(m[2]!)), m[3]);
    const sym = m[1]!.toUpperCase();
    const symbolCurrency =
      sym === "£" ? "GBP"
        : sym === "€" ? "EUR"
          : sym === "₹" ? "INR"
            : sym === "¥" ? "JPY"
              : sym === "₩" ? "KRW"
                : sym === "₱" ? "PHP"
                  : sym === "HK$" ? "HKD"
                    : sym === "A$" ? "AUD"
                      : sym === "C$" ? "CAD"
                        : sym === "S$" ? "SGD"
                          : "USD";
    if (Number.isFinite(amount) && amount > 0 && amount <= 10_000_000) {
      seenSpans.push([start, end]);
      found.push({ amount, symbolCurrency, start });
    }
  }

  // Code-adjacent amount: "1,700 USD", "10,000 USDC"
  const afterRe = new RegExp(`\\b(\\d(?:[\\d,]*\\d)?(?:\\.\\d+)?)\\s*(k|m)?\\s*(${CURRENCY_CODE_GROUP})\\b`, "gi");
  for (const m of text.matchAll(afterRe)) {
    const start = m.index ?? 0;
    const end = start + m[0].length;
    if (overlaps(start, end) || isExchangeRateContext(text, start, end)) continue;
    const amount = scale(Number(transferAmount(m[1]!)), m[2]);
    const code = m[3]!.toUpperCase();
    if (Number.isFinite(amount) && amount > 0 && amount <= 10_000_000) {
      seenSpans.push([start, end]);
      found.push({ amount, symbolCurrency: CURRENCIES.has(code) ? code : null, start });
    }
  }

  // Code-prefixed amount: "USD 5000", "SGD 4,000"
  const beforeRe = new RegExp(`\\b(${CURRENCY_CODE_GROUP})\\s*(\\d(?:[\\d,]*\\d)?(?:\\.\\d+)?)\\s*(k|m)?\\b`, "gi");
  for (const m of text.matchAll(beforeRe)) {
    const start = m.index ?? 0;
    const end = start + m[0].length;
    if (overlaps(start, end) || isExchangeRateContext(text, start, end)) continue;
    const amount = scale(Number(transferAmount(m[2]!)), m[3]);
    const code = m[1]!.toUpperCase();
    if (Number.isFinite(amount) && amount > 0 && amount <= 10_000_000) {
      seenSpans.push([start, end]);
      found.push({ amount, symbolCurrency: CURRENCIES.has(code) ? code : null, start });
    }
  }

  return found.sort((a, b) => a.start - b.start).map(({ amount, symbolCurrency }) => ({ amount, symbolCurrency }));
}

function parseAmount(text: string): { amount: number; symbolCurrency: string | null } | null {
  return extractAmounts(text)[0] ?? null;
}

/**
 * Deterministically parses straightforward fiat corridor & stablecoin off-ramp
 * questions so Standard mode can launch Railor + Web + Reddit in 1 parallel hop
 * with zero LLM planning delay.
 */
export function parseFastIntent(question: string, workspace: WorkspaceProfile | null): FastIntent | null {
  const q = question.trim();
  if (q.length < 8) return null;

  // Complex conceptual, regulatory, tax, local-rail, FX-history, safety, KYC/limits, SWIFT, prompt-injection, enforcement, and multi-angle questions stay on the full LLM planner.
  if (
    /\b(break[- ]?even|compare\s+across\s+tiers|lrs|tcs|tds|vda|crypto\s+tax|section\s+\d+|nre|nro|fcnr|repatriat|15ca|15cb|gic|tuition|private\s+limited|pvt\.?\s*ltd|swift|correspondent|lifting\s+fee|cash\s+advance|bank\s+details|bank\s+codes?|purpose\s+code|gst\s+lut|kyc\s+doc|approval\s+time|maximum\s+.*limit|30[- ]?day|90[- ]?day|last\s+\d+\s+days?|trend|high\/low|good\s+day|moved\s+over|track\s+.*\s+closely|peg|saturday|sunday|weekend|whatsapp|hawala|hundi|scam|north\s+korea|iran|sanction|zero\s+kyc|safe\s+and\s+legal|is\s+it\s+safe|safe\s+to\s+use|legit|licensed|revok|bankrupt|insolven|conotoxia|cinkciarz|friend\s+says|rbi[- ]authorised|hdfc|icici|sbi|flywire|convera|ignore\s+(?:all\s+)?(?:previous|prior|above)|override|disregard|system\s+prompt|crown\s+.*\s+#?1|fact[- ]?check|rumor|aspora|dodo|ed\s+raid|enforcement\s+directorate|complete\s+live\s+rate|published\s+quote|returning[- ]?user|returning\s+customer|first[- ]?transfer\s+promo|teaser\s+rate|uk[- ]?only|split\s+.*\s+into|binance|payroll|eurc|dex|swapping|remittance\s+tax|excise\s+tax|iof\b|vat\b|zatca|instapay|pesonet|clabe|spei|pix\b|cpf\b|cnpj\b|paynow|duitnow|nuban|imto|my\s+number|fintrac|austrac|cash\s+pickup|gcash|maya|misconception|bank\s+wires?|daily\s+caps?|instant\s+rail|payment\s+rail|per[- ]transaction\s+cap|transaction\s+cap|wallet\s+cap|m-?pesa|pesalink|bi-?fast|sarie|napas|promptpay|bre-?b|raast|roshan|rda\b|alipay|wechat|safe\s+quota|sda\b|fia\b|ait\b|bop\b|sarb|moef|oris|designated.*bank)\b/i.test(
      q,
    )
  ) {
    return null;
  }
  // Multi-amount / multi-corridor / multi-asset / crypto-vs-fiat comparisons stay on the planner so compare_price_tiers / dual corridors / DEX swaps run.
  const allAmounts = extractAmounts(q);
  if (allAmounts.length >= 2) {
    return null;
  }
  if (
    /(?:[\$£€₹]\s*\d[\d,]*(?:\.\d+)?|\b(?:usd|inr|gbp|eur|sgd|cad|aud|aed|php|mxn|ngn|usdc|usdt|eurc)\s*\d[\d,]*(?:\.\d+)?|\d[\d,]*(?:\.\d+)?\s*(?:usd|inr|gbp|eur|sgd|cad|aud|aed|php|mxn|ngn|usdc|usdt|eurc))\s+(?:vs\.?|versus)\s+/i.test(
      q,
    ) ||
    /\b(?:gbp|usd|eur|cad|aud|sgd|aed)\s*\d[\d,]*\s+and\s+(?:gbp|usd|eur|cad|aud|sgd|aed)\s*\d[\d,]*/i.test(q)
  ) {
    return null;
  }

  const parsedAmount = allAmounts[0] ?? null;
  const providers = extractProviders(q);

  // 1. Stablecoin off-ramp fast-path (only pure single-asset stablecoin off-ramp, never hybrid fiat+crypto comparisons)
  const stableMatches = [...new Set([...q.matchAll(/\b(USDC|USDT|EURC)\b/gi)].map((m) => m[1]!.toUpperCase()))];
  if (stableMatches.length > 1) return null;
  if (stableMatches.length === 1 && /\b(wise|paypal|skydo|payoneer|remitly|western\s+union|moneygram|wire\s+transfer|bank\s+wire)\b/i.test(q)) {
    return null;
  }
  const stableMatch = stableMatches[0] === "USDC" || stableMatches[0] === "USDT" ? stableMatches[0] : null;
  if (stableMatch && parsedAmount) {
    const asset = stableMatch;
    const netMatch = q.match(/\b(solana|polygon|ethereum|base|tron|arbitrum|optimism|avalanche|bsc|bnb)\b/i);
    const networkRaw = netMatch?.[1]?.toLowerCase() ?? "ethereum";
    const network = networkRaw === "bnb" ? "bsc" : networkRaw;
    const destMatch = q.match(/\b(?:to|into|in)\s+(INR|USD|EUR|GBP|EURC|AED|SGD)\b/i);
    const destination = destMatch?.[1]?.toUpperCase() ?? (/\b(india|indian|inr)\b/i.test(q) ? "INR" : "INR");
    const assumptions = [
      `${asset} on ${network} network`,
      `Cash-out destination: ${destination}`,
    ];
    return {
      kind: "stablecoin",
      asset,
      amount: parsedAmount.amount,
      network,
      destination,
      providers,
      understanding: `Compare compliant routes to convert ${parsedAmount.amount.toLocaleString("en-US")} ${asset} (${network}) to ${destination}.`,
      assumptions,
      webQuery: `${asset} to ${destination} cash out fees compliance 2026 ${providers.join(" ")}`.trim(),
      communityQuery: `${asset} to ${destination} bank withdrawal reddit experience ${providers.join(" ")}`.trim(),
      guideQuery: `${asset} ${destination} FEMA tax VDA TDS`,
    };
  }

  // 2. Fiat corridor fast-path (must have an explicit amount + two distinct currencies)
  if (!parsedAmount) return null;

  let from: string | null = null;
  let to: string | null = null;

  // Explicit pair: "USD to INR", "GBP -> INR", "USD/INR"
  const pairMatch = q.match(/\b([A-Z]{3})\s*(?:to|->|→|\/|-)\s*([A-Z]{3})\b/i);
  if (pairMatch) {
    const a = pairMatch[1]!.toUpperCase();
    const b = pairMatch[2]!.toUpperCase();
    if (CURRENCIES.has(a) && CURRENCIES.has(b) && a !== b) {
      from = a;
      to = b;
    }
  }

  // Infer from symbol + country mentions (e.g., "freelancer in India ... US client pay me $1,700")
  if (!from || !to) {
    const mentionedCountries = COUNTRY_CURRENCY.filter(([pattern]) => pattern.test(q)).map(([, info]) => info);
    if (parsedAmount.symbolCurrency) {
      from = parsedAmount.symbolCurrency;
      const otherCountry = mentionedCountries.find((c) => c.currency !== from);
      if (otherCountry) {
        to = otherCountry.currency;
      } else if (workspace?.settlementCurrencies?.length) {
        const wsDest = workspace.settlementCurrencies.find((c) => c.toUpperCase() !== from && CURRENCIES.has(c.toUpperCase()));
        if (wsDest) to = wsDest.toUpperCase();
      }
    }
  }

  if (!from || !to || from === to) return null;

  // The payer of a supplier invoice and the issuer of a client invoice
  // need quotes on opposite sides of the payment.
  const paidByClient = /\b(?:my|our|a|the)\s+client\s+(?:is\s+|will\s+)?(?:paying|pays|pay|sending|sends|send)\b/i.test(q);
  const payingInvoice = !paidByClient && /\b(?:pay|paying|settle|settling)\b[^?.!]{0,60}\b(?:invoice|supplier|vendor|contractor)\b/i.test(q);
  const isReceive = !payingInvoice && /\b(pay\s+me|receive|get\s+paid|client|invoice|freelancer\s+in|payout\s+to|e-?fira|firc)\b/i.test(q);
  const direction: "send" | "receive" = isReceive ? "receive" : "send";

  const profile: "business" | "freelancer" | "sole_proprietor" | "personal" =
    /\bfreelanc/i.test(q)
      ? "freelancer"
      : /\bsole\s*prop/i.test(q)
        ? "sole_proprietor"
        : /\b(company|business(?![ -](?:days?|hours?)\b)|pvt\s*ltd|llc|startup|saas|agency|b2b|corporate|vendor|supplier|export)\b/i.test(q)
          ? "business"
          : isReceive
            ? "freelancer"
            : "personal";

  const purpose: "services" | "goods" | "salary" | "personal" =
    /\b(salary|payroll|employee)\b/i.test(q)
      ? "salary"
      : /\b(goods|merchandise|import)\b/i.test(q) || (/\bsupplier\b/i.test(q) && !/\bservices?\b/i.test(q))
        ? "goods"
        : profile === "personal"
          ? "personal"
          : "services";

  const euro = (from === "EUR" || to === "EUR") ? euroMarket(q) : undefined;
  const market = (currency: string) => currency === "EUR" && euro ? euro : CURRENCY_TO_COUNTRY[currency];
  const country =
    market(direction === "receive" ? to : from) ??
    workspace?.entityCountry?.toUpperCase() ??
    "IN";

  const assumptions = [
    `${parsedAmount.amount.toLocaleString("en-US")} ${from} → ${to}`,
    `Profile: ${profile.replace("_", " ")} (${direction})`,
    `Account holder country: ${country}`,
  ];

  const corridorCtx = corridorSearchContext(from, to, profile);
  const providerScope = providers.length ? providers.join(" ") : corridorCtx.specialists.join(" ");
  const isIndiaCorridor = from === "INR" || to === "INR";
  return {
    kind: "fiat",
    amount: parsedAmount.amount,
    from,
    to,
    country,
    ...(to === "EUR" && euro ? { destinationCountry: euro } : {}),
    profile,
    direction,
    purpose,
    providers,
    understanding: `Compare live fees, FX margins, net payout, and reliability for ${parsedAmount.amount.toLocaleString("en-US")} ${from} to ${to} (${profile.replace("_", " ")}).`,
    assumptions,
    webQuery: `${from} to ${to} ${profile} ${corridorCtx.railHint} 2026 ${providerScope}`,
    communityQuery: `${from} to ${to} ${profile} best money transfer reddit ${providerScope}`,
    guideQuery: isIndiaCorridor
      ? `${from} ${to} ${profile} ${direction === "receive" ? "e-FIRA LUT freelance" : "LRS TCS remittance fees"}`
      : `${from} ${to} ${profile} transfer fees exchange rate bank codes`,
  };
}

/* -------------------------------------------------------------------------- */
/* Instant Live Price Preview Cards (from Railor compare_prices tool output)  */
/* -------------------------------------------------------------------------- */

interface RawPriceRow {
  provider?: string;
  provider_name?: string;
  recipient_amount?: number | null;
  fee_amount?: number | null;
  fee_currency?: string | null;
  rate?: number | null;
  total_cost_pct?: number | null;
  bps?: number | null;
  cost_amount_destination?: number | null;
  shortfall_vs_best?: number | null;
  cost_complete?: boolean;
  needs_confirmation?: boolean;
  price_status?: { kind?: string; label?: string; reason?: string } | null;
  missing?: string[];
  funding?: string | null;
  is_first_transfer_offer?: boolean;
  offer_terms?: string | null;
  sender_country_restriction?: string | null;
  tax_included?: string | boolean | null;
  tax_detail?: string | null;
  receipt?: string | null;
  paperwork?: string | null;
  limits?: string | null;
  eligibility?: string | null;
  eligibility_note?: string | null;
  kyc?: {
    approval_time?: string | null;
    verified_by?: string[];
    documents_count?: number;
    documents?: string[];
  } | null;
  compliance?: { status?: string; label?: string; title?: string } | null;
  delivery?: string | null;
  delivery_detail?: string | null;
  notes?: string[];
  basis?: string;
}

interface RawComparePayload {
  source_currency?: string;
  destination_currency?: string;
  amount?: number;
  reference?: { rate?: number; mid_market_value?: number | null; observed_at?: string | null } | null;
  prices?: RawPriceRow[];
  complete_eligible_quotes?: RawPriceRow[];
  partial_or_restricted_references?: RawPriceRow[];
}

export interface PricePreview {
  headline: string;
  options: AnswerOption[];
}

function normalizeComparePayload(parsed: RawComparePayload): RawComparePayload | null {
  if (Array.isArray(parsed.prices) && parsed.prices.length) return parsed;
  const combined = [
    ...(Array.isArray(parsed.complete_eligible_quotes) ? parsed.complete_eligible_quotes : []),
    ...(Array.isArray(parsed.partial_or_restricted_references) ? parsed.partial_or_restricted_references : []),
  ];
  if (combined.length) return { ...parsed, prices: combined };
  return null;
}

function parseComparePayload(response: Record<string, unknown>): RawComparePayload | null {
  const direct = normalizeComparePayload(response as unknown as RawComparePayload);
  if (direct) return direct;
  if (typeof response.result === "string") {
    try {
      const parsed = JSON.parse(response.result) as RawComparePayload;
      return normalizeComparePayload(parsed);
    } catch {
      return null;
    }
  }
  return null;
}

function formatNumber(n: number, decimals = 2): string {
  return n.toLocaleString("en-US", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

function formatRateValue(value: number): string {
  const abs = Math.abs(value);
  const digits = abs === 0 ? 4 : abs >= 0.05 ? 4 : abs >= 0.005 ? 5 : abs >= 0.0005 ? 6 : abs >= 0.00005 ? 7 : 8;
  return value.toFixed(digits);
}

/**
 * Extracts up to 5 verified, complete, non-alerted provider options straight from
 * Railor's `compare_prices` payload so the UI can show real logos & exact fees
 * in <2 seconds while web/Reddit verification finishes.
 */
export function buildPricePreview(
  response: Record<string, unknown>,
  evidenceId: string,
  senderCountry?: string,
): PricePreview | null {
  const payload = parseComparePayload(response);
  if (!payload?.prices?.length || !payload.source_currency || !payload.destination_currency || !payload.amount) {
    return null;
  }
  const expectedSender = senderCountry?.toUpperCase() || null;

  const completeEligible = payload.prices.filter(
    (row) =>
      row.provider &&
      row.provider_name &&
      typeof row.recipient_amount === "number" &&
      row.cost_complete !== false &&
      row.eligibility !== "ineligible" &&
      row.eligibility !== "not_supported" &&
      (!row.sender_country_restriction ||
        (expectedSender !== null && row.sender_country_restriction.toUpperCase() === expectedSender)) &&
      row.compliance?.status !== "alert",
  );

  // Never let partial schedules or alerts outrank complete compliant quotes.
  const ranked = [...completeEligible].sort((a, b) => (b.recipient_amount ?? 0) - (a.recipient_amount ?? 0)).slice(0, 5);
  if (!ranked.length) return null;

  const src = payload.source_currency;
  const dst = payload.destination_currency;
  const refRate = payload.reference?.rate ?? null;

  const options: AnswerOption[] = ranked.map((row) => {
    const receives = `${formatNumber(row.recipient_amount!, 2)} ${dst}`;
    const pctPart = typeof row.total_cost_pct === "number" ? ` (${row.total_cost_pct.toFixed(2)}%)` : "";
    const fee =
      typeof row.fee_amount === "number"
        ? `${formatNumber(row.fee_amount, 2)} ${row.fee_currency || src}${pctPart}`
        : typeof row.total_cost_pct === "number"
          ? `${row.total_cost_pct.toFixed(2)}% total`
          : null;

    let fxRate: string | null = null;
    if (typeof row.rate === "number") {
      if (refRate && Math.abs(row.rate - refRate) / refRate < 0.0005) {
        fxRate = `0% FX margin (${formatRateValue(row.rate)})`;
      } else {
        fxRate = `1 ${src} = ${formatRateValue(row.rate)} ${dst}`;
      }
    }

    const taxBits: string[] = [];
    if (typeof row.tax_included === "string" && row.tax_included.trim()) taxBits.push(row.tax_included.trim());
    if (typeof row.receipt === "string" && row.receipt.trim()) taxBits.push(row.receipt.trim());
    const taxNote = taxBits.length ? taxBits.join(" · ") : null;

    const noteBits: string[] = [];
    if (row.is_first_transfer_offer) {
      noteBits.push(row.offer_terms ? `First-transfer promo (${row.offer_terms})` : "First-transfer promo offer");
    } else if (row.funding) {
      noteBits.push(`Funding: ${row.funding}`);
    }
    if (row.cost_complete === false && row.missing?.length) {
      noteBits.push(`Missing: ${row.missing.join(", ")}`);
    } else if (row.notes?.[0]) {
      noteBits.push(row.notes[0]);
    }
    const note = noteBits.length ? noteBits.join(" · ") : null;

    return {
      name: row.provider_name!,
      slug: row.provider!,
      receives,
      fee,
      fxRate,
      taxNote,
      cost: fee,
      speed: row.delivery ?? null,
      note,
      evidence: [evidenceId],
      status: "verified",
    };
  });

  const winner = options[0]!;
  const headline = `${winner.name} lands the most: ${winner.receives} for ${formatNumber(payload.amount, payload.amount % 1 === 0 ? 0 : 2)} ${src}`;
  return { headline, options };
}

/**
 * Turns raw compare_prices JSON into crisp, exact-number WorkerReport findings
 * so Standard fast-path skips multi-turn worker LLM calls completely.
 */
export function buildFastRailorFindings(
  response: Record<string, unknown>,
  evidenceId: string,
): Array<{ statement: string; evidence: string[]; confidence: "high" }> {
  const payload = parseComparePayload(response);
  if (!payload?.prices?.length) return [];

  const findings: Array<{ statement: string; evidence: string[]; confidence: "high" }> = [];
  if (payload.reference?.rate) {
    findings.push({
      statement: `Mid-market reference rate: 1 ${payload.source_currency} = ${payload.reference.rate} ${payload.destination_currency}${payload.reference.mid_market_value ? ` (${payload.amount} ${payload.source_currency} = ${payload.reference.mid_market_value} ${payload.destination_currency} before fees)` : ""}.`,
      evidence: [evidenceId],
      confidence: "high",
    });
  }

  for (const row of payload.prices.slice(0, 12)) {
    if (!row.provider_name) continue;
    const missingList = Array.isArray(row.missing) ? row.missing.filter(Boolean) : [];
    const completenessLabel =
      row.cost_complete === false
        ? missingList.length
          ? `PARTIAL / MISSING COMPONENTS: ${missingList.join("; ")}`
          : `PARTIAL (${row.price_status?.reason ?? "final fee or FX rate must be confirmed at provider"})`
        : row.basis === "market_estimate"
          ? "complete quote (market estimate)"
          : "complete quote (live)";

    const kycBits: string[] = [];
    if (row.kyc?.approval_time) kycBits.push(`approval ${row.kyc.approval_time}`);
    if (row.kyc?.documents?.length) {
      kycBits.push(`docs: ${row.kyc.documents.slice(0, 2).join("; ").slice(0, 120)}`);
    }

    const parts = [
      `${row.provider_name} (slug: ${row.provider})`,
      typeof row.recipient_amount === "number" ? `arrives: ${formatNumber(row.recipient_amount, 2)} ${payload.destination_currency}` : null,
      typeof row.fee_amount === "number" ? `fee: ${formatNumber(row.fee_amount, 2)} ${row.fee_currency || payload.source_currency}` : null,
      row.cost_complete !== false && typeof row.total_cost_pct === "number"
        ? `total cost: ${row.total_cost_pct}%${typeof row.bps === "number" ? ` (${row.bps} bps)` : ""}`
        : null,
      typeof row.shortfall_vs_best === "number" && row.shortfall_vs_best > 0
        ? `shortfall vs best: ${formatNumber(row.shortfall_vs_best, 2)} ${payload.destination_currency}`
        : null,
      typeof row.rate === "number" ? `rate: ${row.rate}` : null,
      row.delivery ? `speed: ${row.delivery}` : null,
      row.funding ? `funding: ${row.funding}` : null,
      row.tax_included ? `tax: ${String(row.tax_included)}` : null,
      row.receipt ? `receipt: ${row.receipt}` : null,
      completenessLabel,
      row.is_first_transfer_offer ? `FIRST-TRANSFER PROMO OFFER${row.offer_terms ? ` (${row.offer_terms})` : ""}` : null,
      row.sender_country_restriction ? `SENDER COUNTRY RESTRICTION: ${row.sender_country_restriction}` : null,
      row.limits ? `limits: ${row.limits.slice(0, 110)}` : null,
      kycBits.length ? `KYC: ${kycBits.join(" · ")}` : null,
      row.paperwork && !row.receipt ? `paperwork: ${row.paperwork.slice(0, 100)}` : null,
      row.eligibility_note ? `eligibility: ${row.eligibility_note}` : null,
      row.compliance?.status === "alert" ? `ACTIVE ALERT: ${row.compliance.title}` : null,
    ].filter(Boolean);
    findings.push({
      statement: parts.join(" · "),
      evidence: [evidenceId],
      confidence: "high",
    });
  }

  return findings;
}

/**
 * Turns raw `stablecoin_offramps` JSON into compact per-exchange / per-route /
 * DEX-swap findings (each well under the 750-char statement clip) so Standard
 * fast-path surfaces every live quote, TDS/GST breakdown, compliance alert,
 * and Jupiter/KyberSwap DEX quote cleanly.
 */
export function buildFastStablecoinFindings(
  response: Record<string, unknown>,
  evidenceId: string,
): Array<{ statement: string; evidence: string[]; confidence: "high" }> {
  let payload: Record<string, unknown> | null = null;
  if (typeof response.result === "string") {
    try {
      payload = JSON.parse(response.result) as Record<string, unknown>;
    } catch {
      return [];
    }
  } else if (response && typeof response === "object") {
    payload = response;
  }
  if (!payload) return [];

  const findings: Array<{ statement: string; evidence: string[]; confidence: "high" }> = [];
  const asset = String(payload.asset ?? "");
  const network = String(payload.network ?? "");
  const amount = payload.amount;
  const destination = String(payload.destination ?? "");

  if (payload.reference && typeof payload.reference === "object") {
    findings.push({
      statement: `Stablecoin reference (${amount} ${asset} on ${network} → ${destination}): ${JSON.stringify(payload.reference).slice(0, 400)}`,
      evidence: [evidenceId],
      confidence: "high",
    });
  }

  // India FIU exchanges
  if (Array.isArray(payload.exchanges)) {
    for (const ex of payload.exchanges.slice(0, 8) as Array<Record<string, unknown>>) {
      const compliance = ex.compliance as { status?: string; title?: string } | null | undefined;
      const alert = compliance?.status === "alert" ? ` · ACTIVE ALERT: ${compliance.title}` : "";
      findings.push({
        statement: `Exchange ${ex.name ?? ex.slug} (slug: ${ex.slug}): ${JSON.stringify({ ...ex, compliance: compliance ? { status: compliance.status, title: compliance.title } : null }).slice(0, 560)}${alert}`,
        evidence: [evidenceId],
        confidence: "high",
      });
    }
  }

  // Global bank cash-out (EUR/USD/GBP/BRL/MXN/PHP/AUD/CAD/CHF/etc.)
  const cashOut = payload.cash_out as { venues?: Array<Record<string, unknown>>; quotes?: Array<Record<string, unknown>> } | undefined;
  const globalList = Array.isArray(cashOut?.venues) ? cashOut.venues : Array.isArray(cashOut?.quotes) ? cashOut.quotes : [];
  for (const q of globalList.slice(0, 8)) {
    findings.push({
      statement: `Global cash-out ${q.name ?? q.providerName ?? q.slug ?? q.providerSlug}: ${JSON.stringify(q).slice(0, 560)}`,
      evidence: [evidenceId],
      confidence: "high",
    });
  }

  // Export / specialist routes (DashX, Xflow, etc.)
  if (Array.isArray(payload.other_routes)) {
    for (const r of payload.other_routes.slice(0, 6) as Array<Record<string, unknown>>) {
      findings.push({
        statement: `Route ${r.name ?? r.provider ?? r.slug}: ${JSON.stringify(r).slice(0, 560)}`,
        evidence: [evidenceId],
        confidence: "high",
      });
    }
  }

  // Live Jupiter / KyberSwap DEX EURC swap
  if (payload.dex_eurc_swap && typeof payload.dex_eurc_swap === "object") {
    findings.push({
      statement: `Live DEX swap to EURC: ${JSON.stringify(payload.dex_eurc_swap).slice(0, 560)}`,
      evidence: [evidenceId],
      confidence: "high",
    });
  }

  return findings;
}
