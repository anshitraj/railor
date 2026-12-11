"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowDown, ArrowUpRight, Clock3, Info, Layers3, Lock, Share2 } from "lucide-react";
import { cn, currencyFlagCode } from "@railor/ui";
import {
  GATEWAY_MARKETS,
  GATEWAYS,
  GATEWAYS_CHECKED,
  arrivesText,
  gatewayDetailTags,
  gatewayListTags,
  methodLabel,
  payerCurrencies,
  paymentMethods,
  quotePayments,
  rateText,
  settlementFor,
  type GatewayMarket,
  type GatewayMethod,
  type GatewayTag,
  type PaymentQuote,
} from "../../lib/gateways";
import { GATEWAY_KYC } from "../../lib/gateway-kyc";
import { gatewaySlug } from "../../lib/gateway-matchup";
import type { OverviewJourney } from "../../lib/overview-journey";
import { ProviderLogo } from "../app/provider-logo";
import { ProviderWordmark } from "../app/provider-wordmark";
import { useChipTooltip } from "../app/use-chip-tooltip";
import { AmountInput, QuoteAmount } from "./animated-amount";
import { CostBreakdown } from "./cost-breakdown";
import { CurrencyPicker } from "./currency-picker";
import layout from "../app/price-check.module.css";
import styles from "./gateway-compare.module.css";

const amountText = (value: number, currency: string) =>
  new Intl.NumberFormat(currency === "INR" ? "en-IN" : "en-US", { style: "currency", currency, maximumFractionDigits: Number.isInteger(value) ? 0 : 2 }).format(value);

const plainNumber = (value: number) => value.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Rupees count in lakh; everyone else in thousands and millions. */
const shortAmount = (value: number, currency: string) =>
  currency === "INR" && value >= 100_000 ? `${value / 100_000}L` : value >= 1_000_000 ? `${value / 1_000_000}M` : value >= 1000 ? `${value / 1000}K` : String(value);

const checkedOn = new Date(`${GATEWAYS_CHECKED}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

const marketFor = (country: string | null | undefined): GatewayMarket =>
  country && country.toUpperCase() in GATEWAY_MARKETS ? (country.toUpperCase() as GatewayMarket) : "IN";

const MARKETS = Object.keys(GATEWAY_MARKETS) as GatewayMarket[];
const currencyNames = new Intl.DisplayNames(["en"], { type: "currency" });
const option = (code: string, name: string, flag = currencyFlagCode(code) ?? undefined) => ({ value: code, label: `${code} — ${name}`, ...(flag ? { flag } : {}) });
/** The currency you receive says which country your business is in. */
const RECEIVE_OPTIONS = MARKETS.map((market) =>
  market === "GLOBAL" ? option("USD", "United States and other countries", "US") : option(GATEWAY_MARKETS[market].currency, GATEWAY_MARKETS[market].label, market),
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

const DETAIL_TABS = ["Overview", "KYC", "Fees & settlement"] as const;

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
export function GatewayCompare({ country }: { country?: string | null }) {
  const [market, setMarket] = useState<GatewayMarket>(() => marketFor(country));
  // A customer paying in dollars is the cross-border case this page is opened for.
  const [paid, setPaid] = useState("USD");
  const [method, setMethod] = useState<GatewayMethod>(() => paymentMethods(marketFor(country), "USD")[0]!);
  const [amountInput, setAmountInput] = useState(() => String(amountsFor(marketFor(country), "USD")[1]));
  const [kindFilter, setKindFilter] = useState<"all" | "gateway" | "merchant_of_record">("all");
  const [picked, setPicked] = useState<string | null>(null);
  const [tab, setTab] = useState<(typeof DETAIL_TABS)[number]>("Overview");

  const { currency: own, label } = GATEWAY_MARKETS[market];
  const foreign = paid !== own;
  const methods = paymentMethods(market, paid);
  const amounts = amountsFor(market, paid);
  const amount = Number(amountInput) > 0 ? Number(amountInput) : 0;

  const fx = useMidRates([`${paid}-${own}`, `USD-${own}`]);
  const mid = fx.read(paid, own);
  const dollar = fx.read("USD", own);
  const midRate = mid && mid !== "failed" ? mid.rate : 0;
  const usdRate = dollar && dollar !== "failed" ? dollar.rate : 0;
  const failed = mid === "failed" || dollar === "failed";

  const rows = quotePayments({ market, paid, amount, method, midRate, usdRate });
  const gatewayCount = rows.filter((row) => row.gateway.kind === "gateway").length;
  const morCount = rows.filter((row) => row.gateway.kind === "merchant_of_record").length;
  const hasBothKinds = gatewayCount > 0 && morCount > 0;
  const effectiveFilter = hasBothKinds ? kindFilter : "all";
  const visibleRows = effectiveFilter === "all" ? rows : rows.filter((row) => row.gateway.kind === effectiveFilter);
  const selected = visibleRows.find((row) => row.gateway.id === picked) ?? visibleRows[0] ?? rows[0]!;
  // Sorted by what arrives, so a complete first row beats even the most the others could pay.
  const best = rows[0]!.net !== null ? rows[0]! : null;
  const bestLabel = best?.complete ? "Cheapest" : "Lowest published fees";

  const choose = (nextMarket: GatewayMarket, nextPaid: string) => {
    setMarket(nextMarket);
    setPaid(nextPaid);
    setMethod(paymentMethods(nextMarket, nextPaid)[0]!);
    setAmountInput(String(amountsFor(nextMarket, nextPaid)[1]));
    setKindFilter("all");
    setPicked(null);
  };
  const pickReceive = (code: string) => {
    const next = MARKETS.find((key) => GATEWAY_MARKETS[key].currency === code) ?? "IN";
    const keep = paid !== own && payerCurrencies(next).includes(paid);
    choose(next, keep ? paid : GATEWAY_MARKETS[next].currency);
  };

  const { gateway, rate, net } = selected;
  const slug = gatewaySlug(gateway.name);
  const cost = costOf(selected);
  const percent = cost !== null && selected.gross ? `${((cost / selected.gross) * 100).toFixed(2)}%` : null;
  const costText = cost === null ? null : `${amountText(cost, own)} · ${percent}${selected.complete ? "" : " or more"}`;
  const receiveLabel = net !== null && !selected.complete ? "You receive, at most" : "You receive";
  const how = (key: GatewayMethod) => (foreign ? "Card from abroad" : methodLabel(key, market));
  const kyc = GATEWAY_KYC[gateway.id];
  const waiting = failed ? "Rate did not load" : !midRate || !usdRate ? "Loading rate" : null;

  return (
    <div className={layout.comparisonLayout}>
      <section className="price-surface p-2.5 sm:p-4" aria-label="Price comparison">
        <div className="relative z-10 flex flex-col gap-2">
          {methods.length > 1 ? (
            <div className={styles.segment} role="group" aria-label="How your customers pay">
              {methods.map((key) => (
                <button key={key} type="button" aria-pressed={key === method} onClick={() => setMethod(key)}>{how(key)}</button>
              ))}
            </div>
          ) : null}

          <div className="relative flex flex-col gap-1.5">
            <div className="rounded-2xl border border-transparent bg-[var(--color-canvas)] px-3 pt-2.5 pb-4 transition focus-within:border-[var(--color-ink)] sm:px-4 sm:pt-4 sm:pb-6">
              <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
                <label htmlFor="gateway-amount" className="text-[11.5px] font-medium text-[var(--color-muted)] sm:text-[12.5px]">Your customer pays</label>
                <div className="ml-auto flex gap-1">
                  {amounts.map((value) => (
                    <button key={value} type="button" onClick={() => setAmountInput(String(value))} className={cn("rounded-md px-1.5 py-0.5 text-[11.5px] font-bold transition sm:text-[12.5px]", amount === value ? "bg-[var(--color-ink)] text-[#fff]" : "text-[var(--color-muted)] hover:text-[var(--color-ink)]")}>{shortAmount(value, paid)}</button>
                  ))}
                </div>
              </div>
              <div className="mt-1 flex items-center gap-2 sm:mt-2 sm:gap-3">
                <AmountInput
                  id="gateway-amount"
                  value={amountInput}
                  onChange={(event) => setAmountInput(event.target.value.replace(/[^\d.]/g, "").replace(/(\..*)\./g, "$1").slice(0, 10))}
                  className="min-w-0 flex-1 bg-transparent font-display text-[clamp(1.45rem,5.5vw,2.25rem)] font-semibold tracking-tight text-[var(--color-ink)] outline-none"
                />
                <CurrencyPicker label="Currency your customer pays in" value={paid} options={payerCurrencies(market).map((code) => option(code, currencyNames.of(code) ?? code))} onChange={(code) => choose(market, code)} />
              </div>
            </div>

            <span aria-hidden className="absolute left-1/2 top-1/2 z-10 grid size-9 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-4 border-[var(--color-surface)] bg-[var(--color-ink)] text-[#fff]"><ArrowDown size={15} /></span>

            <div className="rounded-2xl border border-[var(--color-line)] bg-[var(--color-canvas)] px-3 pt-4 pb-2.5 sm:px-4 sm:pt-6 sm:pb-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11.5px] font-medium text-[var(--color-muted)] sm:text-[12.5px]">{receiveLabel}</span>
                <span className="inline-flex items-center gap-1.5 text-[11px] text-[var(--color-muted)] sm:text-[12px]">
                  via <ProviderWordmark slug={slug} name={gateway.name} size="compact" />
                </span>
              </div>
              <div className="mt-1 flex items-center gap-2 sm:mt-2 sm:gap-3">
                <output aria-live="polite" className="min-w-0 flex-1 truncate font-display text-[clamp(1.45rem,5.5vw,2.25rem)] font-semibold tracking-tight tabular text-[var(--color-ink)]">
                  <QuoteAmount key={own} value={net} identity={gateway.id} placeholder="—" />
                </output>
                <CurrencyPicker label="Your business's currency and country" value={own} options={RECEIVE_OPTIONS} onChange={pickReceive} />
              </div>
              <div className="mt-1 flex flex-wrap items-center justify-between gap-1.5 text-[11px] text-[var(--color-muted)] sm:mt-2 sm:text-[12px]">
                <span>{costText ? <>Cost <span className="font-semibold text-[var(--color-ink-soft)]">{costText}</span></> : rate ? waiting ?? "Enter an amount" : "Fee not published"}</span>
                <span>{arrivesText(settlementFor(gateway, foreign))}</span>
              </div>
              {foreign && midRate ? <p className="mt-1 text-[11px] text-[var(--color-muted)] sm:text-[12px]">1 {paid} = {midRate.toFixed(midRate >= 1 ? 2 : 4)} {own} at mid-market</p> : null}
              {failed ? <p className="mt-1 text-[12px] text-[var(--color-muted)]">The exchange rate did not load. <button type="button" className="font-bold text-[var(--color-orange)] underline" onClick={fx.retry}>Try again</button></p> : null}
            </div>
          </div>

          <a href={gateway.website} target="_blank" rel="noreferrer noopener" className="mt-1 inline-flex w-full items-center justify-center gap-2 rounded-full bg-[var(--color-orange)] px-5 py-3.5 text-[15px] font-bold text-[#fff] shadow-[0_10px_30px_-12px_rgba(233,90,44,.8)] transition hover:bg-[#d94c22]">
            Go to {gateway.name}<ArrowUpRight size={16} aria-hidden />
          </a>
          <Link href="/app/compare?type=gateways" className={styles.secondary}><Share2 size={14} aria-hidden />Compare two gateways and share</Link>
        </div>
      </section>

      <div className={layout.providers}>
        <div className={cn(layout.browserTabs, styles.listHead)}>
          <span className={styles.listTitle}>
            {effectiveFilter === "merchant_of_record" ? "Merchants of record" : "Gateways"}
            <span>{visibleRows.length}</span>
          </span>
          {hasBothKinds ? (
            <div className={styles.kindFilters} role="group" aria-label="Filter by provider type">
              {([
                ["all", `All (${rows.length})`],
                ["gateway", `Gateways (${gatewayCount})`],
                ["merchant_of_record", `MoR (${morCount})`],
              ] as const).map(([value, text]) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={effectiveFilter === value}
                  onClick={() => setKindFilter(value)}
                  className={styles.kindFilter}
                >
                  {text}
                </button>
              ))}
            </div>
          ) : null}
        </div>
        <ol className={layout.providerRows}>
          {visibleRows.map((row) => {
            const total = costOf(row);
            const listTags = gatewayListTags(row, market, foreign);
            return (
              <li key={row.gateway.id}>
                <button type="button" className={layout.providerRow} aria-pressed={row === selected} aria-label={`Select ${row.gateway.name}`} onClick={() => setPicked(row.gateway.id)}>
                  <span className={styles.row}>
                    <ProviderLogo slug={gatewaySlug(row.gateway.name)} name={row.gateway.name} size={44} />
                    <span className={styles.rowName}>
                      <strong>{row.gateway.name}</strong>
                      <span>
                        {row === best ? <em data-tone="accent">{bestLabel}</em> : null}
                        {listTags.map((tag) => (
                          <GatewayTagChip key={tag.label} tag={tag} size="sm" />
                        ))}
                        {settlementFor(row.gateway, foreign)}
                      </span>
                    </span>
                    <span className={styles.rowValue}>
                      <strong>{row.net === null ? (row.rate ? "—" : "Quote only") : <>{row.complete ? null : <small>up to </small>}{amountText(row.net, own)}</>}</strong>
                      <span>{total === null ? (row.rate ? waiting ?? "" : "No published fee") : `Cost ${amountText(total, own)}${row.complete ? "" : "+"}`}</span>
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
        <p className={layout.tableNote}>
          Published list rates, read on {checkedOn}.{foreign && mid && mid !== "failed" ? ` Exchange: ${mid.source}.` : ""} Offers, volume discounts and your contract change them. Railor has not tested any gateway, and nobody pays to be listed or to rank higher.
        </p>
      </div>

      <aside className={layout.selectedPanel} aria-label="Selected gateway">
        <div className={layout.quoteHero}>
          <header className={layout.selectedIdentity}>
            <ProviderLogo slug={slug} name={gateway.name} size={42} loading="eager" />
            <div>
              <h2>{gateway.name}</h2>
              <p>{gateway.kind === "merchant_of_record" ? "Merchant of record" : "Payment gateway"} · {label} · {how(method)}</p>
            </div>
            <span className={layout.quoteStatus} data-basis="published"><Layers3 size={13} aria-hidden />{rate ? "Published rate" : "Quote only"}</span>
          </header>
          <dl className={layout.selectedMetrics}>
            <div>
              <dt>{receiveLabel}</dt>
              <dd>{net === null ? "—" : plainNumber(net)} <small>{own}</small></dd>
            </div>
            <div>
              <dt>Total cost</dt>
              <dd>{costText ?? (rate ? "—" : "Not published")}</dd>
            </div>
            <div>
              <dt>Money arrives</dt>
              <dd>
                <span className={layout.deliverySticker} data-known={settlementFor(gateway, foreign) !== "Not published" || undefined}>
                  <Clock3 size={13} aria-hidden />{settlementFor(gateway, foreign)}
                </span>
              </dd>
            </div>
          </dl>
          <div className={layout.selectedActions}>
            <a href={gateway.website} target="_blank" rel="noreferrer noopener" className={layout.providerAction}>Go to {gateway.name}<ArrowUpRight size={15} aria-hidden /></a>
          </div>
        </div>

        <div className={cn(layout.selectedMeta, styles.detailTags)}>
          {selected === best ? <span data-tone="accent">{bestLabel}</span> : null}
          {gatewayDetailTags(selected, market, foreign).map((tag) => (
            <GatewayTagChip key={tag.label} tag={tag} size="md" />
          ))}
          {gateway.taxPct ? <span>{gateway.taxName} added to the fee</span> : null}
          {kyc?.review && !(foreign && gateway.id === "cashfree") ? <span>{kyc.review}</span> : null}
        </div>
        {gateway.offer && !foreign ? <p className={layout.warning}><Info size={14} aria-hidden />{gateway.offer}</p> : null}
        {conversionNote(selected, paid, own, amount) ? <p className={layout.warning}><Info size={14} aria-hidden />{conversionNote(selected, paid, own, amount)}</p> : null}
        {foreign && gateway.abroad?.note ? <p className={layout.warning}><Info size={14} aria-hidden />{gateway.abroad.note}</p> : null}

        <div className={layout.detailTabs} role="tablist" aria-label="Selected gateway information">
          {DETAIL_TABS.map((name) => (
            <button key={name} type="button" role="tab" aria-selected={tab === name} onClick={() => setTab(name)}>
              <span>{name}</span>
              {tab === name ? <span className={layout.detailTabIndicator} /> : null}
            </button>
          ))}
        </div>
        <div className={layout.detailContent} role="tabpanel">
          {tab === "Overview" ? (
            <CostBreakdown
              gatewayFees={<FeeLines quote={selected} paid={paid} own={own} amount={amount} />}
              amount={amount}
              from={paid}
              to={own}
              recipient={net}
              rate={net !== null && amount > 0 ? net / amount : null}
              midRate={midRate || null}
              complete={selected.complete}
              receiveLabel={receiveLabel}
              providerSlug={slug}
              providerName={gateway.name}
              journey={journeyFor(selected, paid, own, how(method), settlementFor(gateway, foreign))}
            />
          ) : tab === "KYC" ? (
            kyc ? (
              <>
                <ul className={styles.documents}>{kyc.documents.map((document) => <li key={document}>{document}</li>)}</ul>
                <a className={layout.sourceLink} href={kyc.url} target="_blank" rel="noreferrer noopener">{gateway.name}&apos;s own page<ArrowUpRight size={12} aria-hidden /></a>
              </>
            ) : (
              <p className={layout.contextEmpty}>Railor has not read {gateway.name}&apos;s sign-up page yet. Ask them which documents they need.</p>
            )
          ) : (
            <RateSheet quote={selected} paid={paid} own={own} />
          )}
        </div>
      </aside>
    </div>
  );
}

/** What to know about the exchange, where the figures alone would mislead. */
function conversionNote({ conversion, gateway, rate }: PaymentQuote, paid: string, own: string, amount: number): string | null {
  if (!conversion || !rate) return null;
  if (conversion.kind === "unpublished") return `${conversion.by} sets the exchange rate and does not publish its margin, so you receive less than the figure shown.`;
  if (conversion.kind === "customer") return amount > 0 ? `You price this in ${own} and the customer's bank converts from ${paid}. Their bank may add its own fee, so they can pay a little more than ${amountText(amount, paid)}.` : null;
  return conversion.ceiling ? `Includes ${gateway.name}'s conversion margin at its ${conversion.pct}% ceiling.` : null;
}

/** The payment, line by line, down to what reaches the merchant. */
function FeeLines({ quote, paid, own, amount }: { quote: PaymentQuote; paid: string; own: string; amount: number }) {
  const { gateway, rate, gross, fee, tax, conversion, conversionCost, payoutCost, net } = quote;
  if (!rate) return <p className={layout.contextEmpty}>{gateway.name} publishes no fee for this payment. Ask them for a quote.</p>;
  if (gross === null || fee === null || net === null) return null;
  const less = (value: number) => `−${amountText(value, own)}`;
  return (
    <section className={styles.fees} aria-label="Where the money goes">
      <h3>Where the money goes</h3>
      <dl className={layout.factList}>
        {paid !== own ? <div><dt>{amountText(amount, paid)} at mid-market</dt><dd>{amountText(gross, own)}</dd></div> : null}
        <div><dt>{gateway.name} fee · {rateText(rate, GATEWAY_MARKETS[gateway.market].currency, paid)}</dt><dd>{less(fee)}</dd></div>
        {tax ? <div><dt>{gateway.taxName} · {gateway.taxPct}% of the fee</dt><dd>{less(tax)}</dd></div> : null}
        {conversion?.kind === "published" && conversion.pct ? <div><dt>Exchange margin · {conversion.pct}%{conversion.ceiling ? " at most" : ""}</dt><dd>{less(conversionCost ?? 0)}</dd></div> : null}
        {conversion?.kind === "unpublished" ? <div><dt>Exchange margin</dt><dd>Not published</dd></div> : null}
        {conversion?.kind === "customer" ? <div><dt>Exchange margin</dt><dd>None to you</dd></div> : null}
        {payoutCost ? <div><dt>Payout fee · {gateway.abroad?.payoutPct}%</dt><dd>{less(payoutCost)}</dd></div> : null}
        {paid !== own && gateway.abroad?.payoutFeeLabel ? <div><dt>Payout / wire fee</dt><dd>{gateway.abroad.payoutFeeLabel}</dd></div> : null}
        <div><dt>{quote.complete ? "You receive" : "You receive, at most"}</dt><dd>{amountText(net, own)}</dd></div>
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
  const conversion = abroad?.conversion;
  return (
    <>
      <dl className={layout.factList}>
        {priced.methods.map((key) => (
          <div key={key}>
            <dt>{methodLabel(key, gateway.market)}</dt>
            <dd>{gateway.rates[key] ? rateText(gateway.rates[key]!, priced.currency) : "Not published"}</dd>
          </div>
        ))}
        <div>
          <dt>Customer pays another currency</dt>
          <dd>
            {abroadRate ? rateText(abroadRate, priced.currency, paid === own ? "USD" : paid) : "Not published"}
            {conversion?.kind === "published" && conversion.pct ? `, plus ${conversion.pct}% to convert` : ""}
          </dd>
        </div>
        {gateway.taxPct ? <div><dt>Tax on the fee</dt><dd>{gateway.taxPct}% {gateway.taxName}</dd></div> : null}
        <div><dt>Model</dt><dd>{gateway.kind === "merchant_of_record" ? "Merchant of record (handles global VAT/sales tax)" : "Payment gateway (you handle tax compliance)"}</dd></div>
        <div><dt>Money arrives</dt><dd>{gateway.settlement}</dd></div>
        {gateway.payout ? <div><dt>Paying out</dt><dd>{gateway.payout}</dd></div> : null}
        {gateway.restriction ? <div><dt>Trading businesses</dt><dd>{gateway.restriction.text}</dd></div> : null}
      </dl>
      {gateway.note ? <p className={layout.detailIntro}>{gateway.note}</p> : null}
      {gateway.sources.map((url) => (
        <a key={url} className={layout.sourceLink} href={url} target="_blank" rel="noreferrer noopener">{sourceLabel(url)}<ArrowUpRight size={12} aria-hidden /></a>
      ))}
    </>
  );
}

/** The three steps a payment takes, for the overview. */
function journeyFor({ gateway, conversion }: PaymentQuote, paid: string, own: string, method: string, arrives: string): OverviewJourney {
  const converts = paid !== own && conversion?.kind !== "customer";
  return {
    kind: "bank",
    heading: "How you get paid",
    requirementLabel: gateway.kind === "merchant_of_record" ? "Seller account with the merchant of record" : "Business account with the gateway",
    whereBadge: method,
    steps: [
      { title: "Customer pays", detail: paid === own ? `By ${method === "UPI" ? "UPI" : method.toLowerCase()} on your checkout` : `By card, ${converts ? `in ${paid}` : `from ${paid} through their bank`}`, icon: "phone" },
      { title: `${gateway.name} takes its fee`, detail: converts ? `The fee comes out and the rest is converted to ${own}` : "The fee and any tax come out of the payment", icon: "provider", highlightProvider: true },
      { title: "Money reaches your bank", detail: arrives === "Not published" ? "Timing not published" : arrives, icon: "bank" },
    ],
  };
}

/** Visitors without an account see which gateways are compared, not the figures. */
export function GatewayLocked() {
  const names = [...new Set(GATEWAYS.map((gateway) => gateway.name))];
  return (
    <section className={styles.locked} aria-label="Payment gateway comparison">
      <Lock size={22} aria-hidden />
      <h2>Compare what payment gateways charge you</h2>
      <p>UPI, cards, mobile money and bank payments, with fees and settlement times for {names.join(", ")}.</p>
      <Link href="/login?next=%2Fapp%2Fprices%3Fmode%3Dgateways">Sign in to see the fees</Link>
    </section>
  );
}

/** Gateway tag pill with an `(i)` info affordance that opens a frosted tooltip on hover or tap. */
function GatewayTagChip({ tag, size }: { tag: GatewayTag; size: "sm" | "md" }) {
  const { coords, chipProps } = useChipTooltip({ width: 280, height: 150, minTop: 150 });

  return (
    <span
      {...chipProps}
      className={styles.tagChip}
      data-tone={tag.tone}
      data-size={size}
      role="note"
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
