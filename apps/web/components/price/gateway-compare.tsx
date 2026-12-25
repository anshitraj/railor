"use client";

import { VerificationGuide } from "../app/verification-guide";
import rowsUi from "../app/bank-provider-list.module.css";
import { RateHistoryChart } from "./rate-history-chart";
import { ComparisonTabs } from "./comparison-tabs";
import ui from "./provider-summary.module.css";
import { PriceModeTabs } from "../app/price-panels";

import Link from "next/link";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { CalendarClock, CalendarRange, Check, Landmark, Link2, QrCode, Repeat2, Smartphone, Wallet, X, ArrowDown, ArrowUpRight, ChevronRight, Coins, Clock3, CreditCard, Info, Layers3, Share2 } from "lucide-react";
import { cn, currencyFlagCode } from "@railor/ui";
import {
  GATEWAY_MARKETS,
  gatewayDetailTags,
  gatewayRole,
  methodLabel,
  payerCurrencies,
  paymentMethods,
  quotePayments,
  rateText,
  settlementFor,
  type Gateway,
  type GatewayMarket,
  type GatewayTag,
  type PaymentQuote,
} from "../../lib/gateways";
import { GATEWAY_KYC } from "../../lib/gateway-kyc";
import { chargebackPolicy, GATEWAY_PAYMENT_METHODS } from "../../lib/gateway-payment-methods";
import { gatewaySlug } from "../../lib/gateway-matchup";
import { PayoutWave } from "../app/payout-wave";
import { ProviderSearch } from "../app/quote-picker";
import { ProviderLogo } from "../app/provider-logo";
import { ProviderWordmark } from "../app/provider-wordmark";
import { useChipTooltip } from "../app/use-chip-tooltip";
import { AmountInput, QuoteAmount } from "./animated-amount";
import { CostBreakdown } from "./cost-breakdown";
import { CurrencyPicker } from "./currency-picker";
import { SummaryBanner, TransferLimits } from "./provider-summary";
import { extractTransferLimits } from "../../lib/format-provider-facts";
import layout from "../app/price-check.module.css";
import styles from "./gateway-compare.module.css";

const amountText = (value: number, currency: string) =>
  new Intl.NumberFormat(currency === "INR" ? "en-IN" : "en-US", { style: "currency", currency, maximumFractionDigits: Number.isInteger(value) ? 0 : 2 }).format(value);

const plainNumber = (value: number) => value.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Rupees count in lakh; everyone else in thousands and millions. */
const shortAmount = (value: number, currency: string) =>
  currency === "INR" && value >= 100_000 ? `${value / 100_000}L` : value >= 1_000_000 ? `${value / 1_000_000}M` : value >= 1000 ? `${value / 1000}K` : String(value);


const marketFor = (country: string | null | undefined): GatewayMarket => {
  const code = country?.trim().toUpperCase();
  if (!code) return "IN";
  return code in GATEWAY_MARKETS ? (code as GatewayMarket) : "GLOBAL";
};

const MARKETS = Object.keys(GATEWAY_MARKETS) as GatewayMarket[];
const currencyNames = new Intl.DisplayNames(["en"], { type: "currency" });
const option = (code: string, name: string, flag = currencyFlagCode(code) ?? undefined) => ({ value: code, label: `${code} — ${name}`, ...(flag ? { flag } : {}) });
/** The currency you receive says which country your business is in. */
const RECEIVE_OPTIONS = MARKETS.map((market) =>
  market === "GLOBAL"
    ? { value: "GLOBAL", label: "GLOBAL — Sell worldwide (USD)", emoji: "🌍" }
    : option(GATEWAY_MARKETS[market].currency, GATEWAY_MARKETS[market].label, market),
);

/** Quick amounts: the market's own at home, round dollar-sized ones from abroad. */
const amountsFor = (market: GatewayMarket, paid: string) => (paid === GATEWAY_MARKETS[market].currency ? GATEWAY_MARKETS[market].amounts : [50, 200, 1000, 5000]);

/** What the payment loses on its way: fee, tax, exchange margin and payout fee. */
const costOf = (quote: PaymentQuote) => (quote.net === null || quote.gross === null ? null : quote.gross - quote.net);

/** "cashfree.com/pricing", so two pages on one site read as two sources. */
const sourceLabel = (url: string) => {
  const { hostname, pathname } = new URL(url);
  const label = `${hostname.replace(/^www\./, "")}${pathname.replace(/\/$/, "")}`;
  return label.length > 44 ? `${label.slice(0, 43)}…` : label;
};

// Keep the full schedule in the detail card and expose it to assistive technology.
function rowSettlement(value: string) {
  switch (value) {
    case "Paid out monthly, 1st–15th, $100 min": return "Monthly";
    case "Paid out on the 1st and 15th": return "1st and 15th";
    case "Twice a month by default": return "Twice monthly";
    case "Paid out via Stripe Express": return "Via Stripe Express";
    default: return value;
  }
}

const DETAIL_TABS = ["Overview", "KYC", "Fees & limits", "History"] as const;

type Rate = { rate: number; source: string } | "failed";

/** Mid-market rates for the pairs on screen, read once each. */
function useMidRates(pairs: string[]) {
  const [rates, setRates] = useState<Record<string, Rate>>({});
  const [attempt, setAttempt] = useState(0);
  const wanted = pairs.join(",");
  useEffect(() => {
    for (const pair of new Set(wanted.split(","))) {
      const [from, to] = pair.split("-") as [string, string];
      if (from === to) continue;
      fetch(`/api/prices/rate?from=${from}&to=${to}`)
        .then((response) => (response.ok ? (response.json() as Promise<{ rate: number; source: string }>) : Promise.reject(new Error("no rate"))))
        .then((body) => setRates((previous) => ({ ...previous, [pair]: body })))
        .catch(() => setRates((previous) => ({ ...previous, [pair]: previous[pair] ?? "failed" })));
    }
  }, [wanted, attempt]);
  return {
    read: (from: string, to: string) => (from === to ? { rate: 1, source: "" } : rates[`${from}-${to}`]),
    retry: () => {
      setRates({});
      setAttempt((count) => count + 1);
    },
  };
}

/** What a customer pays, what each gateway takes and what reaches the merchant in their own currency. */
export function GatewayCompare({ country, basePath = "/prices" }: { country?: string | null; basePath?: string }) {
  const [market, setMarket] = useState<GatewayMarket>(() => marketFor(country));
  // A customer paying in dollars is the cross-border case this page is opened for.
  const [paid, setPaid] = useState("USD");
  const [amountInput, setAmountInput] = useState(() => String(amountsFor(marketFor(country), "USD")[1]));
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState<string | null>(null);
  const [tab, setTab] = useState<(typeof DETAIL_TABS)[number]>("Overview");

  const { currency: own, label } = GATEWAY_MARKETS[market];
  const foreign = paid !== own;
  const method = paymentMethods(market, paid)[0]!;
  const amounts = amountsFor(market, paid);
  const amount = Number(amountInput) > 0 ? Number(amountInput) : 0;

  const fx = useMidRates([`${paid}-${own}`, `USD-${own}`]);
  const mid = fx.read(paid, own);
  const dollar = fx.read("USD", own);
  const midRate = mid && mid !== "failed" ? mid.rate : 0;
  const usdRate = dollar && dollar !== "failed" ? dollar.rate : 0;
  const failed = mid === "failed" || dollar === "failed";

  const rows = quotePayments({ market, paid, amount, method, midRate, usdRate });
  const filtered = rows.filter(row => row.gateway.name.toLowerCase().includes(query.trim().toLowerCase()));
  const hasUnknownFx = filtered.some(row => row.net !== null && row.conversion?.kind === "unpublished");
  const selected = rows.find((row) => row.gateway.id === picked) ?? rows[0]!;
  // Sorted by what arrives, so a complete first row beats even the most the others could pay.
  const best = rows[0]!.net !== null ? rows[0]! : null;
  const bestLabel = best?.complete ? "Cheapest" : "Lowest published fees";

  const choose = (nextMarket: GatewayMarket, nextPaid: string) => {
    setMarket(nextMarket);
    setPaid(nextPaid);
    setAmountInput(String(amountsFor(nextMarket, nextPaid)[1]));
    setPicked(null);
  };
  const pickReceive = (code: string) => {
    const next = code === "GLOBAL" ? "GLOBAL" : MARKETS.find((key) => key !== "GLOBAL" && GATEWAY_MARKETS[key].currency === code) ?? "GLOBAL";
    const keep = paid !== own && payerCurrencies(next).includes(paid);
    choose(next, keep ? paid : GATEWAY_MARKETS[next].currency);
  };

  const selectGateway = (id: string) => {
    setPicked(id);
    const panel = document.getElementById("selected-gateway");
    if (panel && getComputedStyle(panel).position === "static") {
      panel.scrollIntoView({ block: "start" });
      panel.focus({ preventScroll: true });
    }
  };
  const { gateway, rate, net } = selected;
  const slug = gatewaySlug(gateway.name);
  const cost = costOf(selected);
  const percent = cost !== null && selected.gross ? `${((cost / selected.gross) * 100).toFixed(2)}%` : null;
  const costText = cost === null ? null : `${amountText(cost, own)} · ${percent}${selected.complete ? "" : " or more"}`;
  const receiveLabel = net !== null && !selected.complete ? "You receive, at most" : "You receive";
  const fxNote = conversionNote(selected, paid, own, amount);
  const terms = foreign && !rate ? gateway.internationalTerms : undefined;
  const kyc = GATEWAY_KYC[gateway.id];
  const review = foreign && gateway.id === "cashfree" ? undefined : kyc?.review;
  const waiting = failed ? "Rate did not load" : !midRate || !usdRate ? "Loading rate" : null;

  return (
    <div className={layout.comparisonLayout}>
      <section className="price-surface px-2.5 pb-2.5 sm:px-3 sm:pb-3" aria-label="Price comparison">
        <PriceModeTabs mode="gateways" base={basePath} />
        <div className="relative z-10 flex flex-col gap-2">
          <div className="relative flex flex-col gap-1.5">
            <div className="rounded-2xl border border-transparent bg-[var(--color-canvas)] px-3 pt-2.5 pb-4 transition focus-within:border-[var(--color-ink)] sm:pb-5">
              <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
                <label htmlFor="gateway-amount" className="text-[11.5px] font-medium text-[var(--color-muted)] sm:text-[12.5px]">Your customer pays</label>
                <div className="ml-auto flex gap-1">
                  {amounts.map((value) => (
                    <button key={value} type="button" onClick={() => setAmountInput(String(value))} className={cn("rounded-md px-1.5 py-0.5 text-[11.5px] font-bold transition sm:text-[12.5px]", amount === value ? "bg-[var(--color-ink)] text-[#fff]" : "text-[var(--color-muted)] hover:text-[var(--color-ink)]")}>{shortAmount(value, paid)}</button>
                  ))}
                </div>
              </div>
              <div className="mt-1 flex items-center gap-2 sm:gap-3">
                <AmountInput
                  id="gateway-amount"
                  value={amountInput}
                  onChange={(event) => setAmountInput(event.target.value.replace(/[^\d.]/g, "").replace(/(\..*)\./g, "$1").slice(0, 10))}
                  className="min-w-0 flex-1 bg-transparent font-display text-[clamp(1.25rem,5.5vw,1.625rem)] font-semibold tracking-tight text-[var(--color-ink)] outline-none"
                />
                <CurrencyPicker label="Currency your customer pays in" value={paid} options={payerCurrencies(market).map((code) => option(code, currencyNames.of(code) ?? code))} onChange={(code) => choose(market, code)} />
              </div>
            </div>

            <span aria-hidden className="relative z-10 mx-auto -my-[21px] grid size-9 place-items-center rounded-full border-4 border-[var(--color-surface)] bg-[var(--color-ink)] text-[#fff]"><ArrowDown size={15} /></span>

            <div className="rounded-2xl border border-[var(--color-line)] bg-[var(--color-canvas)] px-3 pt-5 pb-2.5 sm:pt-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11.5px] font-medium text-[var(--color-muted)] sm:text-[12.5px]">{receiveLabel}</span>
                <span className="inline-flex items-center gap-1.5 text-[11px] text-[var(--color-muted)] sm:text-[12px]">
                  via <ProviderWordmark slug={slug} name={gateway.name} size="compact" />
                </span>
              </div>
              <div className="mt-1 flex items-center gap-2 sm:gap-3">
                <output aria-live="polite" className="min-w-0 flex-1 truncate font-display text-[clamp(1.25rem,5.5vw,1.625rem)] font-semibold tracking-tight tabular text-[var(--color-ink)]">
                  <QuoteAmount key={own} value={net} identity={gateway.id} placeholder="—" />
                </output>
                <CurrencyPicker label="Your business's currency and country" value={market === "GLOBAL" ? "GLOBAL" : own} options={RECEIVE_OPTIONS} onChange={pickReceive} />
              </div>
              <div className="mt-1 flex flex-wrap items-center justify-between gap-1.5 text-[11px] text-[var(--color-muted)] sm:text-[12px]">
                <span>{costText ? <>Cost <span className="font-semibold text-[var(--color-ink-soft)]">{costText}</span></> : rate ? waiting ?? "Enter an amount" : terms?.label ?? "Fee not published"}</span>
              </div>
              {foreign && midRate ? <p className="mt-1 text-[11px] text-[var(--color-muted)] sm:text-[12px]">1 {paid} = {midRate.toFixed(midRate >= 1 ? 2 : 4)} {own} at mid-market</p> : null}
              {failed ? <p className="mt-1 text-[12px] text-[var(--color-muted)]">The exchange rate did not load. <button type="button" className="font-bold text-[var(--color-orange)] underline" onClick={fx.retry}>Try again</button></p> : null}
            </div>
          </div>

          <button type="button" className={styles.jump} onClick={() => selectGateway(gateway.id)}>
            View {gateway.name} details <ArrowDown size={15} aria-hidden />
          </button>
          <Link href={basePath === "/prices" ? "/tools/compare?type=gateways" : "/app/compare?type=gateways"} className={styles.secondary}><Share2 size={14} aria-hidden />Compare two gateways and share</Link>
        </div>
      </section>

      <div className={cn(layout.providers, layout.compactProviders)}>
        <div className={cn(layout.browserTabs, styles.listHead)}>
          <span className={styles.listTitle}>Prices <span>{rows.length}</span></span>
          {hasUnknownFx && <span className={styles.fxKey}>“Up to” excludes FX markup</span>}
        </div>
        <div className={layout.searchBar}><ProviderSearch query={query} onChange={setQuery} /></div>
        {!filtered.length && <p className={layout.contextEmpty}>No matching providers.</p>}
        <ol className={rowsUi.list} data-expanded>
          {filtered.map((row) => {
            const total = costOf(row);
            const terms = foreign && !row.rate ? row.gateway.internationalTerms : undefined;
            const settlement = settlementFor(row.gateway, foreign);
            const role = gatewayRole(row.gateway);
            const explanation = [`${role.heading}. ${role.detail}`, terms?.detail, settlement !== "Not published" && settlement].filter(Boolean).join(" ");
            return (
              <li key={row.gateway.id}>
                <button type="button" className={cn(rowsUi.row, styles.gatewayRow)} aria-pressed={row === selected}
                  aria-label={`Select ${row.gateway.name}`} aria-description={explanation} onClick={() => selectGateway(row.gateway.id)}>
                  <span className={rowsUi.logo}><ProviderLogo slug={gatewaySlug(row.gateway.name)} name={row.gateway.name} size={44} /></span>
                  <span className={cn(rowsUi.identity, styles.identity)}>
                    <span className={cn(rowsUi.heading, styles.heading)}>
                      <strong className={rowsUi.name}>{row.gateway.name}</strong>
                      <span className={styles.role} data-tone={role.tone} title={explanation}>{role.label}</span>
                    </span>
                    <span className={cn(rowsUi.terms, styles.terms)}>
                      <span>{total === null ? (row.rate ? waiting : terms?.summary ?? "No published fee") : `Cost ${amountText(total, own)}${row.complete ? "" : "+"}`}</span>
                      {settlement !== "Not published" && <span title={settlement}> · {rowSettlement(settlement)}</span>}
                    </span>
                  </span>
                  <span className={cn(rowsUi.result, styles.result)}>
                    <strong className={rowsUi.amount}>{row.net === null ? (row.rate ? "—" : terms?.label ?? "Quote only") : <>{!row.complete && <small>Up to </small>}{amountText(row.net, own)}</>}</strong>
                    {row === best ? <span className={rowsUi.best}>{bestLabel}</span> : null}
                  </span>
                  <ChevronRight size={16} aria-hidden />
                </button>
              </li>
            );
          })}
        </ol>
        <p className={layout.tableNote}>
          Published list rates.{foreign && mid && mid !== "failed" ? ` Exchange: ${mid.source}.` : ""} Offers, volume discounts and your contract change them. Railor has not tested any gateway, and nobody pays to be listed or to rank higher.
        </p>
      </div>

      <aside id="selected-gateway" tabIndex={-1} className={layout.selectedPanel} aria-label="Selected gateway">
        <div className={layout.quoteHero} data-priced>
          <header className={layout.selectedIdentity}>
            <ProviderLogo slug={slug} name={gateway.name} size={34} loading="eager" />
            <div>
              <h2>{gateway.name}</h2>
              <p>{gatewayRole(gateway).heading} · {label}</p>
            </div>
            <span className={layout.quoteStatus} data-basis="published"><Layers3 size={13} aria-hidden />{!rate ? terms ? "Card terms" : "Quote only" : selected.complete ? "Published rate" : "Estimate"}</span>
          </header>
          <dl className={layout.selectedMetrics}>
            <div>
              <PayoutWave />
              <dt>{receiveLabel}</dt>
              <dd>{net === null ? "—" : plainNumber(net)} <small>{own}</small></dd>
            </div>
            <div>
              <Coins size={21} aria-hidden />
              <dt>{terms ? "Card terms" : "Total cost"}</dt>
              <dd>{costText ?? (rate ? "—" : terms?.label ?? "Not published")}</dd>
            </div>
            <div>
              <Clock3 size={21} aria-hidden />
              <dt>Settlement</dt>
              <dd>{settlementFor(gateway, foreign)}</dd>
            </div>
          </dl>
          <div className={styles.gatewayAction}>
            <a href={gateway.website} target="_blank" rel="noreferrer noopener" className={layout.providerAction}>Go to {gateway.name}<ArrowUpRight size={15} aria-hidden /></a>
          </div>
        </div>

        <div className={cn(layout.selectedMeta, styles.detailTags)}>
          {selected === best ? <span data-tone="accent">{bestLabel}</span> : null}
          {gatewayDetailTags(selected, market, foreign).map((tag) => (
            <GatewayTagChip key={tag.label} tag={tag} size="md" />
          ))}
          {foreign && gateway.abroad?.payoutFeeLabel && (
            <button type="button" className={styles.payoutFee} onClick={() => setTab("Fees & limits")}>Payout fees <ChevronRight size={13} aria-hidden /></button>
          )}
        </div>
        {terms && <p className={cn(layout.warning, styles.fxNote)}><Info size={14} aria-hidden />
          <span>{terms.detail} <a className="underline" href={terms.source} target="_blank" rel="noreferrer noopener">Source</a></span>
        </p>}
        {fxNote && <p className={cn(layout.warning, styles.fxNote)}><Info size={14} aria-hidden />{fxNote}</p>}

        <ComparisonTabs tabs={DETAIL_TABS} tab={tab} setTab={setTab} label="Selected gateway information">
          {tab === "Overview" ? (
            <>
              <GatewayPaymentMethods gateway={gateway} />
              <div className={ui.wrap}>
                <div className={styles.taxCard}>
                  <div>
                    <h3>Sales tax</h3>
                    <p>{gatewayRole(gateway).detail}</p>
                    {gateway.taxPct ? <p>{gateway.taxName} on the processing fee is separate. See Fees &amp; limits for the breakdown.</p> : null}
                  </div>
                  <CostBreakdown
                    gateway
                    onViewFees={() => setTab("Fees & limits")}
                    amount={amount}
                    from={paid}
                    to={own}
                    recipient={net}
                    rate={net !== null && amount > 0 ? net / amount : null}
                    midRate={midRate || null}
                    complete={selected.complete}
                  />
                </div>
                <GatewayTradeoffs quote={selected} paid={paid} />
              </div>
            </>
          ) : tab === "KYC" ? (
            kyc ? (
              <>
                <VerificationGuide useProviderWording key={gateway.id} provider={gateway.name} documents={kyc.documents} kyc={{
                  appliesTo: "you",
                  country: market === "GLOBAL" ? undefined : market,
                  scope: `Business account with ${gateway.name} · ${label}`,
                  approvalTime: review ? { label: review, detail: review, url: kyc.url } : null,
                }} />
                <a className={layout.sourceLink} href={kyc.url} target="_blank" rel="noreferrer noopener">{gateway.name}&apos;s own page<ArrowUpRight size={12} aria-hidden /></a>
              </>
            ) : (
              <p className={layout.contextEmpty}>Ask {gateway.name} which documents you need for a business account.</p>
            )
          ) : tab === "History" ? (
            foreign ? (
              <RateHistoryChart mode="bank" from={paid} to={own} amount={amount}
                caption={`Daily market rate before ${gateway.name} fees and exchange margins`} />
            ) : (
              <p className={layout.contextEmpty}>Both payment and settlement are in {own}. Choose a different payment currency to see exchange rate history.</p>
            )
          ) : (
            <div className={ui.wrap}>
              <SummaryBanner title="Processing fee and tax" art="gateway"
                value={selected.fee == null ? terms?.label ?? "Ask for a quote" : amountText(selected.fee + (selected.tax ?? 0), own)}>
                {gateway.taxPct ? `${gateway.taxPct}% ${gateway.taxName} on the processing fee` : gatewayRole(gateway).label}
              </SummaryBanner>
              <FeeLines quote={selected} paid={paid} own={own} amount={amount} />
              <AdditionalFees gateway={gateway} paid={paid} />
              {gateway.limits?.length ? (
                <TransferLimits
                  limits={extractTransferLimits(gateway.limits, { from: paid, to: own, amount })}
                />
              ) : null}
              {!foreign && gateway.offer && <p className={ui.note}>{gateway.offer}</p>}
              <details key={gateway.id} className={styles.rates}>
                <summary>All rates and sources</summary>
                <RateSheet quote={selected} paid={paid} own={own} />
              </details>
            </div>
          )}
        </ComparisonTabs>
      </aside>
    </div>
  );
}

function GatewayTradeoffs({ quote, paid }: { quote: PaymentQuote; paid: string }) {
  const { gateway, conversion, rate } = quote;
  const support = GATEWAY_PAYMENT_METHODS[gateway.id];
  const benefits = [
    support?.recurring?.supported ? "Supports recurring payments." : `Accepts ${support?.methods.slice(0, 2).join(" and ") ?? "online payments"}.`,
    gateway.kind === "merchant_of_record" ? "Handles applicable buyer sales tax."
      : rate ? "Publishes the processing fee for this payment." : "Lists payment methods before setup.",
  ];
  const risks = [
    !rate ? "You need a quote to compare costs."
      : conversion?.kind === "unpublished" ? "The payout excludes an unknown exchange margin."
      : gateway.abroad?.payoutFeeLabel && conversion ? gateway.abroad.payoutFeeLabel
      : "Your contract may change the published rate.",
    !support?.recurring ? "Recurring billing is unconfirmed."
      : !support.recurring.supported ? "Only one-time payments are supported."
      : !chargebackPolicy(gateway.id, paid) ? "Confirm dispute fees before accepting payments."
      : "Disputes can add costs beyond this estimate.",
  ];
  return <div className={styles.tradeoffs}>
    <section><h3>Benefits</h3><ul>{benefits.map(point => <li key={point}><Check size={16} aria-hidden />{point}</li>)}</ul></section>
    <section><h3>Risks</h3><ul>{risks.map(point => <li key={point}><X size={16} aria-hidden />{point}</li>)}</ul></section>
  </div>;
}

function PaymentMark({ name }: { name: string }) {
  const logo = name.startsWith("UPI") ? "networks/upi-mark.svg" : name === "PayPal" ? "gateways/paypal.png" : null;
  if (logo) return <img src={`/brand/${logo}`} alt="" width={16} height={16} />;
  const Icon = /card|visa/i.test(name) ? CreditCard : /bank|debit|eft/i.test(name) ? Landmark
    : name === "EMI" ? CalendarRange : /pay later|afterpay/i.test(name) ? CalendarClock
    : /QR/i.test(name) ? QrCode : /link/i.test(name) ? Link2
    : /mobile|USSD/i.test(name) ? Smartphone : Wallet;
  return <Icon size={16} aria-hidden />;
}

function GatewayPaymentMethods({ gateway }: { gateway: Gateway }) {
  const support = GATEWAY_PAYMENT_METHODS[gateway.id];
  const recurring = support?.recurring;
  return (
    <section className={cn(ui.banner, styles.support)} aria-label="Supported payment methods">
      <header>
        <h3><CreditCard size={17} aria-hidden />What’s supported</h3>
        <a href={support?.url ?? gateway.website} target="_blank" rel="noopener noreferrer"
          aria-label={`View payment methods on ${gateway.name}’s site`}>
          Provider site <ArrowUpRight size={14} aria-hidden />
        </a>
      </header>
      {support ? (
        <>
          <ul>{support.methods.map((name) => <li key={name}><PaymentMark name={name} />{name}</li>)}</ul>
          <div className={styles.billing}>
            <span data-supported={recurring?.supported}>
              <Repeat2 size={15} aria-hidden />
              {!recurring ? "Recurring payments unconfirmed" : recurring.supported ? "Recurring payments" : "One-time payments only"}
            </span>
            <p>Availability varies by country, currency and account.</p>
          </div>
        </>
      ) : <p>Check with {gateway.name} for available payment methods.</p>}
    </section>
  );
}

function AdditionalFees({ gateway, paid }: { gateway: Gateway; paid: string }) {
  const support = GATEWAY_PAYMENT_METHODS[gateway.id];
  const rows = [
    ["Recurring payments", support?.recurring],
    ["Refund fee", support?.refund],
    ["Chargeback fee", chargebackPolicy(gateway.id, paid)],
  ] as const;
  return (
    <section className={styles.fees} aria-label="Subscriptions, refunds and disputes">
      <h3>Subscriptions, refunds and disputes</h3>
      <p className={styles.policyNote}>These costs are separate from the one-time payment estimate.</p>
      <dl className={layout.factList}>
        {rows.map(([name, policy]) => (
          <div key={name}>
            <dt>{policy ? (
              <a className={styles.policyLink} target="_blank" rel="noopener noreferrer" href={policy.url}
                aria-label={`${name} policy at ${gateway.name}`}>
                {name}<ArrowUpRight size={13} aria-hidden />
              </a>
            ) : name}</dt>
            <dd>{policy?.detail ?? <span className={styles.unconfirmed}>Confirm with {gateway.name}</span>}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

/** What to know about the exchange, where the figures alone would mislead. */
function conversionNote({ conversion, gateway, rate }: PaymentQuote, paid: string, own: string, amount: number): string | null {
  if (!conversion || !rate || amount <= 0) return null;
  if (conversion.kind === "unpublished") return `FX markup unknown. ${conversion.by} sets the final rate, so you may receive less.`;
  if (conversion.kind === "customer") return `The buyer’s bank converts ${paid} to ${own} and may charge the buyer a fee.`;
  return conversion.ceiling ? `The estimate includes ${gateway.name}’s maximum ${conversion.pct}% exchange markup. Your payout may be higher.` : null;
}

/** The payment, line by line, down to what reaches the merchant. */
function FeeLines({ quote, paid, own, amount }: { quote: PaymentQuote; paid: string; own: string; amount: number }) {
  const { gateway, rate, gross, fee, tax, conversion, conversionCost, payoutCost, net } = quote;
  if (!rate && paid !== own && gateway.internationalTerms) return null;
  if (!rate) return <p className={layout.contextEmpty}>{gateway.name} publishes no fee for this payment. Ask them for a quote.</p>;
  if (gross === null || fee === null || net === null) return null;
  const less = (value: number) => `−${amountText(value, own)}`;
  return (
    <section className={styles.fees} aria-label="Where the money goes">
      <h3>Where the money goes</h3>
      <dl className={layout.factList}>
        {paid !== own ? <div><dt>{amountText(amount, paid)} at mid-market</dt><dd>{amountText(gross, own)}</dd></div> : null}
        <div><dt>{gateway.name} fee · {rateText(rate, GATEWAY_MARKETS[gateway.market].currency, paid)}</dt><dd>{less(fee)}</dd></div>
        {tax ? <div><dt>{gateway.taxName} · {gateway.taxPct}% of the processing fee</dt><dd>{less(tax)}</dd></div> : null}
        {conversion?.kind === "published" && conversion.pct ? <div><dt>Exchange margin · {conversion.pct}%{conversion.ceiling ? " at most" : ""}</dt><dd>{less(conversionCost ?? 0)}</dd></div> : null}
        {conversion?.kind === "unpublished" ? <div><dt>FX margin</dt><dd className={styles.fx}>Unknown · excluded</dd></div> : null}
        {conversion?.kind === "customer" ? <div><dt>Exchange margin</dt><dd>None to you</dd></div> : null}
        {payoutCost ? <div><dt>Payout fee · {gateway.abroad?.payoutPct}%</dt><dd>{less(payoutCost)}</dd></div> : null}
        {paid !== own && gateway.abroad?.payoutFeeLabel ? <div><dt>Payout terms</dt><dd>{gateway.abroad.payoutFeeLabel}</dd></div> : null}
        <div className={styles.netLine}><dt>{quote.complete ? "You receive" : "You receive at most"}</dt><dd>{amountText(net, own)}</dd></div>
      </dl>
    </section>
  );
}

/** Every published rate of one gateway, and the pages they were read on. */
function RateSheet({ quote, paid, own }: { quote: PaymentQuote; paid: string; own: string }) {
  const { gateway } = quote;
  const priced = GATEWAY_MARKETS[gateway.market];
  const abroad = gateway.abroad;
  const abroadRate = abroad?.by?.[paid] ?? abroad?.rate ?? abroad?.by?.USD;
  const conversion = paid === own ? abroad?.conversion : quote.conversion;
  return (
    <>
      <dl className={layout.factList}>
        {priced.methods.map((key) => (
          <div key={key}>
            <dt>{methodLabel(key, gateway.market)}</dt>
            <dd>{gateway.rates[key] ? rateText(gateway.rates[key]!, priced.currency)
              : key === "international_card" ? gateway.internationalTerms?.label ?? "Not published" : "Not published"}</dd>
          </div>
        ))}
        <div>
          <dt>Customer pays another currency</dt>
          <dd>
            {abroadRate ? rateText(abroadRate, priced.currency, paid === own ? "USD" : paid) : gateway.internationalTerms?.label ?? "Not published"}
            {conversion?.kind === "published" && conversion.pct ? `, plus ${conversion.ceiling ? "up to " : ""}${conversion.pct}% to convert` : ""}
          </dd>
        </div>
        {gateway.taxPct ? <div><dt>Tax on the fee</dt><dd>{gateway.taxPct}% {gateway.taxName}</dd></div> : null}
        {gateway.payout && <div><dt>Paying out</dt><dd>{gateway.payout}</dd></div>}
        {gateway.restriction ? <div><dt>Trading businesses</dt><dd>{gateway.restriction.text}</dd></div> : null}
      </dl>
      {gateway.note ? <p className={layout.detailIntro}>{gateway.note}</p> : null}
      {gateway.checkedOn && <p className={layout.detailIntro}>Rates checked <time dateTime={gateway.checkedOn}>{gateway.checkedOn}</time></p>}
      {gateway.sources.map((url) => (
        <a key={url} className={layout.sourceLink} href={url} target="_blank" rel="noreferrer noopener">{sourceLabel(url)}<ArrowUpRight size={12} aria-hidden /></a>
      ))}
    </>
  );
}

/** Gateway tag pill with an `(i)` info affordance that opens a frosted tooltip on hover or tap. */
function GatewayTagChip({ tag, size }: { tag: GatewayTag; size: "sm" | "md" }) {
  const { coords, chipProps, open, close } = useChipTooltip({ width: 280, height: 150, minTop: 150 });

  return (
    <span
      {...chipProps}
      className={styles.tagChip}
      data-tone={tag.tone}
      data-size={size}
      role="note"
      tabIndex={0}
      onFocus={event => { if (event.currentTarget.matches(":focus-visible")) open(); }}
      onBlur={close}
      onKeyDown={(event) => { if (event.key === "Escape") close(); }}
      aria-label={`${tag.label}: ${tag.heading}. ${tag.detail}`}
    >
      <span>{tag.label}</span>
      <span className={styles.tagInfoIcon} aria-hidden>
        <Info size={size === "sm" ? 10 : 11} />
      </span>
      {coords && typeof document !== "undefined"
        ? createPortal(
            <div
              role="tooltip"
              className={styles.tagPopover}
              data-tone={tag.tone}
              data-flip={coords.flip || undefined}
              style={{ left: `${coords.left}px`, top: `${coords.top}px` }}
            >
              <div className={styles.tagPopoverHead}>
                <span className={styles.tagPopoverDot} aria-hidden />
                <strong>{tag.heading}</strong>
              </div>
              <p className={styles.tagPopoverBody}>{tag.detail}</p>
              {tag.extra ? <small className={styles.tagPopoverFoot}>{tag.extra}</small> : null}
            </div>,
            document.body,
          )
        : null}
    </span>
  );
}
