import "server-only";
import { packConverter } from "./pack-converter";
import { withConverterDelivery } from "./converter-delivery";
import { converterResult } from "./converter-result";
import { promotionsFor, recordPriceCheck } from "./quote-history";
import { after } from "next/server";
import { and, eq, inArray } from "drizzle-orm";
import { PAYOUT_ADAPTERS, calculatorSlugsFor, comparePrices, feePageChecks, getAdapter, priceWebChecks, savedWebChecks, surveyProviderSlug, waitForWebChecks, CustomerContext, type PriceCheckInput, type PriceCheckResult } from "@railor/core";
import { evidence, fees, getDb, providerConnections, providers } from "@railor/database";
import { getConnectionCredentials } from "./connections";
import { getIntentOptions } from "./reference";
import { partnerComparisonFeed } from "./wise-comparison-feed";
import { transferAmount } from "./transfer-amount";
import { getPlatformQuoteChecks } from "./platform-pricing";
import { providerMarketCoverage } from "./provider-market";
import { attachMarketPricingEvidence } from "./market-pricing-evidence";
import { observationRequestKey, loadPublicQuoteObservations, savePublicQuoteObservation, warmProviderCalculators } from "./public-quote-observations";
import { countryCurrency, countryMatchesCurrency, CURRENCY_HOME_COUNTRY, defaultAmountForCurrency, defaultPriceCountry, priceDestination } from "./price-destination";
import { providerIdentity } from "./price-display";
import { browserProviders, guestTicket } from "./guest-plan";
import { publicPages, scheduledCalculators } from "./scheduled-calculators";
import { loadTTData } from "./bank-tt-data";
import { ttCurrencies } from "./bank-tt";
import { money2IndiaEvidence } from "./money2india-evidence";

/** Fiat payout networks whose connected accounts return the customer's own price. */
const ACCOUNT_PRICED = [
  { slug: "wise", name: "Wise" },
  { slug: "airwallex", name: "Airwallex" },
  { slug: "xflow", name: "Xflow" },
  { slug: "dlocal", name: "dLocal" },
];
const guestCurrencies = [
  ["TOP", "Tongan paʻanga", "TO"], ["GNF", "Guinean franc", "GN"],
  ["CUP", "Cuban peso", "CU"], ["FJD", "Fijian dollar", "FJ"],
  ["ERN", "Eritrean nakfa", "ER"], ["GMD", "Gambian dalasi", "GM"], ["WST", "Samoan tala", "WS"],
] as const;
const guestCurrencyByCountry = Object.fromEntries(guestCurrencies.map(([value, , country]) => [country, value]));
const DLOCAL_CURRENCIES = new Set([
  "BRL", "MXN", "ARS", "COP", "CLP", "PEN", "UYU", "PYG", "BOB", "CRC", "DOP", "GTQ", "HNL",
  "INR", "IDR", "MYR", "PHP", "THB", "VND", "ZAR", "NGN", "KES", "GHS", "EGP", "MAD", "TRY", "PKR", "BDT",
]);
const PUBLIC_CALCULATORS = new Set(["wise", "remitly", "xoom", "aspora", "ofx", "world-remit", "sendwave", "lemfi", "careem-pay", "taptap-send", "instarem", "ria", "western-union", "transfergo", "nala", "bookmyforex", "rextie", "walutomat", "bitso", "airwallex", "al-ansari-exchange", "atlantic-money", "flutterwave", "singx", "pandaremit", "koronapay", "kambista", "paysend", "moneymatch", "smiles-remit", "remitbee", "internetowykantor", "dcom", "pangea", "felix-pago", "orbitremit", "alaan", "globalwebpay", "xflow", "onepip", "wallex", "currencyfair", "gmo-aozora", "profee"]);

/**
 * Price check for a workspace: its own connected accounts first (production
 * connections only — sandbox prices aren't real), then public and published
 * prices. Credentials are decrypted here and never leave the server.
 * `paidWork: false` (the free API check) starts no web check or calculator run.
 */
export async function runPriceCheck(organizationId: string | null, input: PriceCheckInput, {
  paidWork = true, compact = false, fresh = false, onFirstPrices, intraday = false, publicTransport,
}: { paidWork?: boolean; compact?: boolean; fresh?: boolean; intraday?: boolean; publicTransport?: typeof fetch; onFirstPrices?: (prices: PriceCheckResult) => void } = {}) {
  if (intraday && (organizationId || paidWork || !compact)) throw new Error("Intraday captures require a public, unpaid comparison");
  // Guests have no connected account IDs to resolve. The fallback names below
  // already cover every public provider in the connection list.
  const [options, db] = await Promise.all([input.destinationCountry ? null : getIntentOptions(), getDb()]);
  input = { ...input, destinationCountry: priceDestination(input, { ...options?.currencyByCountry, ...guestCurrencyByCountry }) };
  const bankEvidence = compact ? [] : money2IndiaEvidence(input).catch(() => []);
  // Resolve this workspace's accounts concurrently with public calculators.
  // Only account quotes and the final availability list need to wait for them.
  const accountsReady = (async () => {
    const rows = organizationId ? await db.select({ id: providers.id, slug: providers.slug, name: providers.name })
      .from(providers).where(inArray(providers.slug, ACCOUNT_PRICED.map((p) => p.slug))) : [];
    const connected = new Map<string, Record<string, string>>();
    const sandboxOnly = new Set<string>();
    if (organizationId) {
      // Xflow alone can price a recipient's own account. Resolve independent accounts together.
      const eligible = rows.filter(row => input.context?.direction !== "receive" || row.slug === "xflow");
      const accounts = await Promise.all(eligible.map(async row => ({
        slug: row.slug, credentials: await getConnectionCredentials(organizationId, row.id),
      })));
      for (const { slug, credentials } of accounts) {
        if (!credentials) continue;
        if (credentials.environment === "production") connected.set(slug, credentials);
        else sandboxOnly.add(slug);
      }
    }
    const nameOf = (slug: string) => rows.find((r) => r.slug === slug)?.name ?? ACCOUNT_PRICED.find((p) => p.slug === slug)?.name ?? slug;
    return { connected, sandboxOnly, nameOf };
  })();

  // Run the independent reads alongside the providers. Evidence still attaches
  // to the final validated result, and every request reads current fee records.
  const readEvidence = async () => {
    if (compact) return null;
    const coverage = providerMarketCoverage(input);
    const captured = coverage.providers.length ? await db.select({
      providerSlug: providers.slug, summary: fees.summary, product: fees.product,
      destinationCurrency: fees.destinationCurrency, sourceUrl: evidence.sourceUrl,
      observedAt: fees.lastVerifiedAt,
    }).from(fees).innerJoin(providers, eq(providers.id, fees.providerId))
      .leftJoin(evidence, eq(evidence.id, fees.evidenceId))
      .where(and(eq(providers.isDemo, false), inArray(providers.slug, coverage.providers.map(provider => provider.providerSlug)))) : [];
    return { coverage, captured };
  };
  const comparison = comparePrices(input, {
    supplierEstimates: paidWork && !intraday && input.includeMarket === true,
    comparisonFeed: input.includeMarket && !intraday ? partnerComparisonFeed() : undefined,
    fresh: fresh || intraday,
    publicTransport:intraday ? publicTransport : undefined,
    // Scheduled windows keep their existing sources unless a private browser is
    // configured and the request matches a guest calculator's exact budget.
    guestCalculators: !intraday ? publicPages
      : process.env.RAILOR_PRICING_BROWSER_WS?.trim() && !organizationId && guestTicket({
        from: input.sourceCurrency, to: input.destinationCurrency, amount: input.amount,
        profile: input.context?.profile === "personal" ? "personal" : "business",
      }) ? scheduledCalculators : undefined,
    firstPrices: onFirstPrices ? { deliver: onFirstPrices, webChecks: savedWebChecks } : undefined,
    // Every scheduled observation is immutable, so wait for OFX's bounded
    // calculator request instead of using the interactive cutoff.
    deferPublicQuote: intraday ? undefined : pending => {
      try { after(() => pending); } catch { /* Outside a Next request the fetch is already running. */ }
    },
    // The daily fee watch's re-reads move a published fee's date forward while its page is unchanged.
    feePageChecks,
    // Google-grounded checks of what each row implies; new checks run in the background.
    // Each new check is paid, so only a signed-in workspace starts one. Public pages,
    // anonymous requests and jobs without a workspace show what is already saved.
    webChecks: async (claims) => {
      if (!organizationId || !paidWork) return savedWebChecks(claims);
      const checks = await priceWebChecks(claims);
      if (checks.pending.size) after(() => waitForWebChecks());
      return checks;
    },
    platformQuotes: organizationId ? async (req) => getPlatformQuoteChecks({ sourceAsset: req.sourceCurrency, destinationCurrency: req.destinationCurrency, destinationCountry: req.destinationCountry, amount: req.amount }) : undefined,
    connectable: async () => {
      const { connected, nameOf } = await accountsReady;
      return ACCOUNT_PRICED.filter((p) => {
        const dir = input.context?.direction;
        const profile = input.context?.profile;
        if (p.slug === "xflow") return input.destinationCurrency === "INR" && dir === "receive" && profile !== "personal";
        if (p.slug === "airwallex") return dir !== "receive" && profile !== "personal";
        if (p.slug === "dlocal") return dir !== "receive" && profile !== "personal" && DLOCAL_CURRENCIES.has(input.destinationCurrency);
        return dir !== "receive";
      }).map((p) => ({ slug: p.slug, name: nameOf(p.slug), connected: connected.has(p.slug) }));
    },
    connectedQuotes: async (req) => {
      const { connected, nameOf } = await accountsReady;
      return Promise.all(
        [...connected].map(async ([slug, credentials]) => {
          const adapter = getAdapter(slug);
          try {
            const quote = await adapter!.getQuote!(credentials, { sourceAsset: req.sourceCurrency, destinationCurrency: req.destinationCurrency, destinationCountry: req.destinationCountry, amount: req.amount });
            return { providerSlug: slug, providerName: nameOf(slug), quote };
          } catch (error) {
            return { providerSlug: slug, providerName: nameOf(slug), error: "The connected account could not return a quote. Check its currency access and permissions." };
          }
        }),
      );
    },
  });
  // Keep scheduled captures independent from cached observations, daily writes and account offers.
  if (intraday) {
    const result = await comparison;
    const browserFresh = result.rows.filter(row => browserProviders.has(row.providerSlug)
      && row.basis === "live_public" && row.profileAssessment?.status !== "not_supported"
      && !row.webChecks?.some(check => check.state === "contradicted")
      && !(row.profileAssessment?.priceApplicable === false && row.profileAssessment.status !== "unconfirmed")
      && row.recipientAmount !== null && row.recipientAmount > 0 && row.rate !== null && row.rate > 0
      && (!result.reference || Math.abs(row.rate / result.reference.rate - 1) <= 0.15));
    if (browserFresh.length) {
      await Promise.allSettled(browserFresh.map(row => savePublicQuoteObservation(result.input, row)));
    }
    return result;
  }
  // Start the exact-request fallback lookup alongside live sources. Live
  // responses always win. Recheck the key and expiry after slow providers.
  const [result, marketEvidence, promotions, snapshots, { connected, sandboxOnly }] = await Promise.all([
    comparison,
    readEvidence(),
    promotionsFor({ from: input.sourceCurrency, to: input.destinationCurrency, profile: input.context?.profile }),
    fresh ? Promise.resolve([]) : loadPublicQuoteObservations(input).catch(() => []),
    // A failed lookup must fail the check, never quietly drop account prices.
    accountsReady,
  ]);
  for (const slug of sandboxOnly) {
    if (!connected.has(slug)) {
      const entry = result.unavailable.find((u) => u.providerSlug === slug);
      if (entry) entry.reason = "Only a sandbox connection — sandbox prices aren't real. Connect production to see your price.";
    }
  }
  for (const check of result.platformQuotes ?? []) {
    const entry = result.unavailable.find(u => u.providerSlug === check.providerSlug);
    if (entry && check.status === "quoted") entry.reason = "Railor's backend FX observation is shown separately below. Connecting your own account is optional, for account-specific pricing.";
  }
  const cachedQuotes = fresh
    ? []
    : observationRequestKey(input) === observationRequestKey(result.input)
      ? snapshots.filter(row => Date.parse(row.expiresAt ?? "") > Date.now())
      : await loadPublicQuoteObservations(result.input).catch(() => []);
  const cachedProviders = new Set(cachedQuotes.map(row => providerIdentity(row.providerSlug)));
  const observations = result.rows.filter(row => row.basis === "live_public" && row.recipientAmount !== null
    && row.profileAssessment?.status !== "not_supported" && PUBLIC_CALCULATORS.has(row.providerSlug)
    && !cachedProviders.has(row.providerSlug));
  if (observations.length) after(async () => {
    await Promise.allSettled(observations.map(row => savePublicQuoteObservation(result.input, row)));
  });
  const found = new Set(result.rows.filter(row => row.profileAssessment?.status === "not_supported" || (row.basis !== "market_estimate" && row.recipientAmount !== null)).map(row => providerIdentity(row.providerSlug)));
  const reused = cachedQuotes.filter(row => !found.has(providerIdentity(row.providerSlug)));
  result.rows.push(...reused);
  if (result.surveyEstimates && reused.length) {
    const seen = new Set(reused.map(r => surveyProviderSlug(r.providerSlug)));
    result.surveyEstimates = result.surveyEstimates.filter(r => !seen.has(r.providerSlug));
  }
  // Background calculator warming is opt-in (RAILOR_AUTO_WARM_CALCULATORS=true or RAILOR_AUTO_WARM_TINYFISH=true)
  // so page views, bots, 20s polling, and daily crons never silently burn credits. On-demand "Get quote" still works.
  const autoWarm = process.env.RAILOR_AUTO_WARM_CALCULATORS === "true" || process.env.RAILOR_AUTO_WARM_TINYFISH === "true";
  if (paidWork && autoWarm && input.includeMarket && calculatorSlugsFor(result.input).some(slug => !found.has(slug) && !cachedQuotes.some(row => providerIdentity(row.providerSlug) === slug))) {
    const present = new Set([...found, ...cachedQuotes.map(row => providerIdentity(row.providerSlug))]);
    const referenceRate = result.reference?.rate ?? null;
    try { after(() => warmProviderCalculators(result.input, referenceRate, present).catch(() => undefined)); } catch { /* outside a request: nothing to warm for */ }
  }
  // The small calculators only show ranked rows. The full comparison keeps its evidence and survey.
  if (compact) {
    delete result.surveyEstimates;
    delete result.historicalPricing;
    delete result.marketCoverage;
  } else {
    const { coverage, captured } = marketEvidence!;
    result.marketCoverage = attachMarketPricingEvidence(coverage, input.destinationCurrency, result.rows, result.unavailable,
      [...await bankEvidence, ...captured.map(fee => ({ ...fee, observedAt: fee.observedAt?.toISOString() ?? null }))]);
  }
  // Keep today's public quotes for the history chart, after the response is on its way.
  const recordable = [...result.rows];
  const recordInput = { ...result.input, profile: input.context?.profile ?? "personal" };
  try { after(() => recordPriceCheck(recordInput, recordable, result.reference?.rate ?? null)); } catch { void recordPriceCheck(recordInput, recordable, result.reference?.rate ?? null); }
  return Object.assign(result, { promotions });
}

/** Providers this workspace can send real money through right now (production connections). */
export async function productionConnectedSlugs(organizationId: string): Promise<string[]> {
  const db = await getDb();
  const rows = await db
    .select({ slug: providers.slug })
    .from(providerConnections)
    .innerJoin(providers, eq(providers.id, providerConnections.providerId))
    .where(and(eq(providerConnections.organizationId, organizationId), eq(providerConnections.status, "connected"), eq(providerConnections.environment, "production")));
  return [...new Set(rows.map((r) => r.slug))];
}

const STABLECOINS = new Set(["USDC", "USDT", "EURC", "PYUSD", "DAI", "USDP", "FDUSD", "USDE", "RLUSD"]);

/** Start the first check on the server. The form can stream before the providers answer. */
export async function startPricePage(params: Record<string, string | undefined>, organizationId: string | null, entityCountry?: string | null, profile: CustomerContext["profile"] = "business", options: { compact?: boolean; converter?: boolean } = {}) {
  const { currencies, ...initial } = await resolvePriceInput(params, entityCountry, profile);
  const { from, to, amount, market, context, destinationCountry } = initial;
  // Start the bank sheet with the quote instead of a separate round trip
  // after hydration. Keep the same feed, validation, and refresh policy.
  const currency = ttCurrencies.find(code => code === from);
  const initialBanks = options.converter && currency && to === "INR"
    ? loadTTData().then(({ data, today }) => ({ currency, banks: data[currency], today })).catch(() => null)
    : undefined;
  // React can send the first validated prices independently of the final ranking.
  let deliver!: (prices: PriceCheckResult | null) => void;
  const firstPrices = new Promise<PriceCheckResult | null>(resolve => { deliver = resolve; });
  const quote = async () => {
    if (from === to) return { result: null, error: "Pick two different currencies." };
    if (context.direction === "receive" && context.paymentMethod === "card") return { result: null, error: undefined };
    try {
      const result = await runPriceCheck(organizationId, { sourceCurrency: from, destinationCurrency: to, destinationCountry, amount, includeMarket: market, context }, { ...options, onFirstPrices: first => deliver(options.converter ? withConverterDelivery(first) : first) });
      return { result: options.converter ? await packConverter(converterResult(withConverterDelivery(result))) : result, error: undefined };
    } catch {
      return { result: null, error: "Price comparison is temporarily unavailable. Please try again shortly." };
    }
  };
  return { currencies, initial, initialBanks, firstPrices, quote: quote().finally(() => deliver(null)), executable: Object.keys(PAYOUT_ADAPTERS) };
}

/** Content pages that render a finished comparison still await the same check. */
export async function loadPricePage(...args: Parameters<typeof startPricePage>) {
  const { quote, firstPrices: _firstPrices, ...page } = await startPricePage(...args);
  return { ...page, ...await quote };
}

/**
 * The pair, amount and customer context a price page would check for these
 * query params and this workspace — the same defaults a saved pair opens with.
 */
export async function resolvePriceInput(params: Record<string, string | undefined>, entityCountry?: string | null, profile: CustomerContext["profile"] = "business") {
  const options = await getIntentOptions();
  const currencies = options.currencies.filter((c) => /^[A-Z]{3}$/.test(c.value) && !STABLECOINS.has(c.value));
  for (const [value, name, flag] of guestCurrencies) {
    if (!currencies.some(c => c.value === value)) currencies.push({ value, label: value + " — " + name, flag });
  }
  const known = new Set(currencies.map((c) => c.value));
  // A new or incomplete directory can omit currencies handled by public
  // calculators. Preserve the linked pair when displaying and editing a quote.
  const names = new Intl.DisplayNames(["en"], { type: "currency" });
  for (const [value, home] of Object.entries(CURRENCY_HOME_COUNTRY)) {
    if (known.has(value)) continue;
    const name = names.of(value);
    const flag = value.startsWith("X") ? undefined : value === "EUR" ? "EU" : home;
    currencies.push({ value, label: name && name !== value ? value + " — " + name : value, flag });
    known.add(value);
  }
  const pick = (v: string | undefined, fallback: string) => (v && known.has(v.trim().toUpperCase()) ? v.trim().toUpperCase() : fallback);
  // A shared payment link describes the account holder, who may be in a
  // different country from the person (or crawler) opening the page.
  const requestedCountry = params.country?.toUpperCase();
  const entity = requestedCountry && /^[A-Z]{2}$/.test(requestedCountry)
    ? requestedCountry : (entityCountry ?? "").trim().toUpperCase();
  const currencyFor = (country: string) => {
    const currency = options.currencyByCountry[country] ?? countryCurrency(country);
    return currency && known.has(currency) ? currency : undefined;
  };
  const home = currencyFor(entity);
  const requestedDestination = params.destinationCountry?.trim().toUpperCase();
  const destinationCountry = requestedDestination && /^[A-Z]{2}$/.test(requestedDestination) ? requestedDestination : undefined;
  const noPair = !params.from && !params.to;
  const receiving = params.direction === "receive" || (noPair && !params.direction && profile === "freelancer");
  const sending = params.direction === "send" || (noPair && !receiving && entity !== "IN");
  const otherCurrency = (currency: string) => currency === "USD" ? "EUR" : "USD";
  const target = (destinationCountry && currencyFor(destinationCountry)) ?? (receiving ? home : undefined);
  const from = pick(params.from, sending && home ? home : otherCurrency(pick(params.to, target ?? "INR")));
  const defaultTo = sending && entity ? otherCurrency(from) : home ?? (!entity || entity === "IN" ? "INR" : "EUR");
  const to = pick(params.to, target ?? (defaultTo === from ? otherCurrency(from) : defaultTo));
  const amount = Math.min(100_000_000_000, Math.max(1, Number(transferAmount(params.amount ?? "")) || defaultAmountForCurrency(from)));
  // Show the broad comparison set on first load for every visitor. It remains
  // optional because Wise's consumer estimates are context, not executable
  // business quotes.
  const market = params.market === undefined ? true : params.market === "1";
  const direction = receiving || (params.direction !== "send" && (!entity || entity === "IN") && to === "INR") ? "receive" : "send";
  const rawCountry = defaultPriceCountry(entity, from, direction);
  const resolvedCountry = direction === "send" && !countryMatchesCurrency(rawCountry, from)
    ? CURRENCY_HOME_COUNTRY[from] ?? rawCountry
    : rawCountry;
  const context = readCustomerContext((key) => params[key], {
    profile, country: resolvedCountry, direction, purpose: (params.profile ?? profile) === "personal" ? "personal" : "services",
  });
  return { currencies, from, to, amount, market, context, destinationCountry };
}

/** Query string → price-check input, clamped; null when unusable. */
export function parsePriceQuery(params: URLSearchParams | Record<string, string | undefined>) {
  const get = (k: string) => (params instanceof URLSearchParams ? params.get(k) : params[k]) ?? undefined;
  const from = get("from")?.trim().toUpperCase();
  const to = get("to")?.trim().toUpperCase();
  const amount = Number(get("amount"));
  const destination = get("destinationCountry")?.trim().toUpperCase();
  if (!from || !to || !/^[A-Z]{3}$/.test(from) || !/^[A-Z]{3}$/.test(to) || from === to || !(amount > 0)) return null;
  if (destination && !/^[A-Z]{2}$/.test(destination)) return null;
  const hasContext = ["profile", "country", "direction", "purpose", "paymentMethod"].some((key) => get(key) !== undefined);
  const parsed = CustomerContext.safeParse({ profile: get("profile"), country: get("country"), direction: get("direction"), purpose: get("purpose"), paymentMethod: get("paymentMethod") || undefined });
  if (hasContext && !parsed.success) return null;
  return { sourceCurrency: from, destinationCurrency: to, ...(destination ? { destinationCountry: destination } : {}), amount: Math.min(100_000_000_000, amount), includeMarket: get("market") === "1", ...(hasContext && parsed.success ? { context: parsed.data } : {}) };
}

function readCustomerContext(get: (key: string) => string | undefined, fallback: CustomerContext): CustomerContext {
  const direction = get("direction") ?? fallback.direction;
  const profile = get("profile") ?? fallback.profile;
  const parsed = CustomerContext.safeParse({ profile, country: get("country")?.toUpperCase() ?? fallback.country, direction, purpose: get("purpose") ?? fallback.purpose, paymentMethod: get("paymentMethod") || defaultPaymentMethod(direction, profile) });
  return parsed.success ? parsed.data : fallback;
}

/**
 * When receiving, compare one way of paying at a time. Family money usually
 * arrives through a transfer app the sender uses; a client invoice is usually
 * paid by bank transfer into the recipient's account.
 */
export function defaultPaymentMethod(direction: string | undefined, profile: string | undefined): CustomerContext["paymentMethod"] {
  if (direction !== "receive") return undefined;
  return profile === "personal" ? "transfer_service" : "local_bank";
}
