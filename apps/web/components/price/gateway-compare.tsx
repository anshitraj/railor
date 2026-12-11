"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowDown, ArrowUpRight, Clock3, Info, Layers3, Lock, Share2 } from "lucide-react";
import { cn } from "@railor/ui";
import {
  compareGateways,
  GATEWAY_MARKETS,
  GATEWAYS,
  GATEWAYS_CHECKED,
  methodLabel,
  rateText,
  type GatewayCost,
  type GatewayMarket,
  type GatewayMethod,
} from "../../lib/gateways";
import { GATEWAY_KYC } from "../../lib/gateway-kyc";
import { gatewaySlug } from "../../lib/gateway-matchup";
import type { OverviewJourney } from "../../lib/overview-journey";
import { ProviderLogo } from "../app/provider-logo";
import { ProviderWordmark } from "../app/provider-wordmark";
import { AmountInput, QuoteAmount } from "./animated-amount";
import { CostBreakdown } from "./cost-breakdown";
import { CurrencyPicker } from "./currency-picker";
import layout from "../app/price-check.module.css";
import styles from "./gateway-compare.module.css";

const amountText = (value: number, currency: string) =>
  new Intl.NumberFormat(currency === "INR" ? "en-IN" : "en-US", { style: "currency", currency, maximumFractionDigits: Number.isInteger(value) ? 0 : 2 }).format(value);

const plainNumber = (value: number) => value.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const shortAmount = (value: number) => (value >= 100_000 ? `${value / 100_000}L` : value >= 1000 ? `${value / 1000}K` : String(value));

const checkedOn = new Date(`${GATEWAYS_CHECKED}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

const marketFor = (country: string | null | undefined): GatewayMarket =>
  country && country.toUpperCase() in GATEWAY_MARKETS ? (country.toUpperCase() as GatewayMarket) : "IN";

const MARKETS = Object.keys(GATEWAY_MARKETS) as GatewayMarket[];
/** The currency picker chooses the market: each market has its own currency. */
const MARKET_OPTIONS = MARKETS.map((market) => ({
  value: GATEWAY_MARKETS[market].currency,
  label: GATEWAY_MARKETS[market].label,
  ...(market === "GLOBAL" ? { emoji: "🌍" } : { flag: market }),
}));

/** "2 working days (T+2); foreign payments typically 7" reads as "2 working days" in a headline. */
const shortSettlement = (text: string) => (text.startsWith("Not stated") ? "Not published" : text.split(/[;(]/)[0]!.trim());

const feeTotal = (row: GatewayCost) => (row.fee === null ? null : row.fee + (row.tax ?? 0));

/** "cashfree.com/pricing", so two pages on one site read as two sources. */
const sourceLabel = (url: string) => {
  const { hostname, pathname } = new URL(url);
  const label = `${hostname.replace(/^www\./, "")}${pathname.replace(/\/$/, "")}`;
  return label.length > 44 ? `${label.slice(0, 43)}…` : label;
};

const DETAIL_TABS =["Overview", "KYC", "Fees & settlement"] as const;

/** What each gateway takes from one payment, what reaches the merchant and when. */
export function GatewayCompare({ country }: { country?: string | null }) {
  const [market, setMarket] = useState<GatewayMarket>(() => marketFor(country));
  const [method, setMethod] = useState<GatewayMethod>(GATEWAY_MARKETS[marketFor(country)].methods[0]!);
  const [amountInput, setAmountInput] = useState(String(GATEWAY_MARKETS[marketFor(country)].amounts[1]));
  const [picked, setPicked] = useState<string | null>(null);
  const [tab, setTab] = useState<(typeof DETAIL_TABS)[number]>("Overview");
  const { currency, methods, amounts, label } = GATEWAY_MARKETS[market];
  const amount = Number(amountInput) > 0 ? Number(amountInput) : 0;
  const rows = compareGateways(market, method, amount);
  const selected = rows.find((row) => row.gateway.id === picked) ?? rows[0]!;
  const best = rows[0]!.net !== null && !rows[0]!.rate?.plus ? rows[0]! : null;

  const pickCurrency = (code: string) => {
    const next = MARKETS.find((key) => GATEWAY_MARKETS[key].currency === code) ?? "IN";
    setMarket(next);
    setMethod(GATEWAY_MARKETS[next].methods[0]!);
    setAmountInput(String(GATEWAY_MARKETS[next].amounts[1]));
    setPicked(null);
  };

  const { gateway, rate, net } = selected;
  const slug = gatewaySlug(gateway.name);
  const fee = feeTotal(selected);
  const percent = fee !== null && amount > 0 ? `${((fee / amount) * 100).toFixed(2)}%` : null;
  const rateLine = rate ? `${rateText(rate, currency)}${gateway.taxPct ? ` + ${gateway.taxPct}% ${gateway.taxName} on the fee` : ""}` : null;
  const kyc = GATEWAY_KYC[gateway.id];

  return (
    <div className={layout.comparisonLayout}>
      <section className="price-surface p-2.5 sm:p-4" aria-label="Price comparison">
        <div className="relative z-10 flex flex-col gap-2">
          <div className={styles.segment} role="group" aria-label="How your customers pay">
            {methods.map((key) => (
              <button key={key} type="button" aria-pressed={key === method} onClick={() => setMethod(key)}>{methodLabel(key, market)}</button>
            ))}
          </div>

          <div className="relative flex flex-col gap-1.5">
            <div className="rounded-2xl border border-transparent bg-[var(--color-canvas)] px-3 pt-2.5 pb-4 transition focus-within:border-[var(--color-ink)] sm:px-4 sm:pt-4 sm:pb-6">
              <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
                <label htmlFor="gateway-amount" className="text-[11.5px] font-medium text-[var(--color-muted)] sm:text-[12.5px]">Your customer in {market === "GLOBAL" ? "any country" : label} pays</label>
                <div className="ml-auto flex gap-1">
                  {amounts.map((value) => (
                    <button key={value} type="button" onClick={() => setAmountInput(String(value))} className={cn("rounded-md px-1.5 py-0.5 text-[11.5px] font-bold transition sm:text-[12.5px]", amount === value ? "bg-[var(--color-ink)] text-[#fff]" : "text-[var(--color-muted)] hover:text-[var(--color-ink)]")}>{shortAmount(value)}</button>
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
                <CurrencyPicker label="Customer's country and currency" value={currency} options={MARKET_OPTIONS} onChange={pickCurrency} />
              </div>
            </div>

            <span aria-hidden className="absolute left-1/2 top-1/2 z-10 grid size-9 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-4 border-[var(--color-surface)] bg-[var(--color-ink)] text-[#fff]"><ArrowDown size={15} /></span>

            <div className="rounded-2xl border border-[var(--color-line)] bg-[var(--color-canvas)] px-3 pt-4 pb-2.5 sm:px-4 sm:pt-6 sm:pb-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11.5px] font-medium text-[var(--color-muted)] sm:text-[12.5px]">You receive</span>
                <span className="inline-flex items-center gap-1.5 text-[11px] text-[var(--color-muted)] sm:text-[12px]">
                  via <ProviderWordmark slug={slug} name={gateway.name} size="compact" />
                </span>
              </div>
              <div className="mt-1 flex items-center gap-2 sm:mt-2 sm:gap-3">
                <output aria-live="polite" className="min-w-0 flex-1 truncate font-display text-[clamp(1.45rem,5.5vw,2.25rem)] font-semibold tracking-tight tabular text-[var(--color-ink)]">
                  <QuoteAmount key={currency} value={net} identity={gateway.id} placeholder="—" />
                </output>
                <label className={styles.gatewayPick}>
                  <ProviderLogo slug={slug} name={gateway.name} size={24} loading="eager" />
                  <select aria-label="Gateway" value={gateway.id} onChange={(event) => setPicked(event.target.value)}>
                    {rows.map((row) => <option key={row.gateway.id} value={row.gateway.id}>{row.gateway.name}</option>)}
                  </select>
                </label>
              </div>
              <div className="mt-1 flex flex-wrap items-center justify-between gap-1.5 text-[11px] text-[var(--color-muted)] sm:mt-2 sm:text-[12px]">
                <span>{fee !== null ? <>Cost <span className="font-semibold text-[var(--color-ink-soft)]">{amountText(fee, currency)} · {percent}</span></> : "Fee not published"}</span>
                <span>Arrives {shortSettlement(gateway.settlement).toLowerCase()}</span>
              </div>
            </div>
          </div>

          <a href={gateway.website} target="_blank" rel="noreferrer noopener" className="mt-1 inline-flex w-full items-center justify-center gap-2 rounded-full bg-[var(--color-orange)] px-5 py-3.5 text-[15px] font-bold text-[#fff] shadow-[0_10px_30px_-12px_rgba(233,90,44,.8)] transition hover:bg-[#d94c22]">
            Go to {gateway.name}<ArrowUpRight size={16} aria-hidden />
          </a>
          <Link href="/app/compare?type=gateways" className={styles.secondary}><Share2 size={14} aria-hidden />Compare two gateways and share</Link>
        </div>
      </section>

      <div className={layout.providers}>
        <div className={layout.browserTabs}><span className={styles.listTitle}>Gateways<span>{rows.length}</span></span></div>
        <ol className={layout.providerRows}>
          {rows.map((row) => {
            const current = row === selected;
            const total = feeTotal(row);
            return (
              <li key={row.gateway.id}>
                <button type="button" className={layout.providerRow} aria-pressed={current} aria-label={`Select ${row.gateway.name}`} onClick={() => setPicked(row.gateway.id)}>
                  <span className={styles.row}>
                    <ProviderLogo slug={gatewaySlug(row.gateway.name)} name={row.gateway.name} size={44} />
                    <span className={styles.rowName}>
                      <strong>{row.gateway.name}</strong>
                      <span>
                        {row === best ? <em data-tone="accent">Cheapest</em> : null}
                        {row.gateway.kind === "merchant_of_record" ? <em>Merchant of record</em> : null}
                        {shortSettlement(row.gateway.settlement)}
                      </span>
                    </span>
                    <span className={styles.rowValue}>
                      <strong>{row.net === null ? "Quote only" : amountText(row.net, currency)}</strong>
                      <span>{total === null ? "No published rate" : `Fee ${amountText(total, currency)}`}</span>
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
        <p className={layout.tableNote}>
          Published list rates, read on {checkedOn}. Offers, volume discounts and your contract change them. Railor has not tested any gateway, and nobody pays to be listed or to rank higher.
        </p>
      </div>

      <aside className={layout.selectedPanel} aria-label="Selected gateway">
        <div className={layout.quoteHero}>
          <header className={layout.selectedIdentity}>
            <ProviderLogo slug={slug} name={gateway.name} size={42} loading="eager" />
            <div>
              <h2>{gateway.name}</h2>
              <p>{gateway.kind === "merchant_of_record" ? "Merchant of record" : "Payment gateway"} · {label} · {methodLabel(method, market)}</p>
            </div>
            <span className={layout.quoteStatus} data-basis="published"><Layers3 size={13} aria-hidden />{rate ? "Published rate" : "Quote only"}</span>
          </header>
          <dl className={layout.selectedMetrics}>
            <div>
              <dt>You receive</dt>
              <dd>{net === null ? "—" : plainNumber(net)} <small>{currency}</small></dd>
            </div>
            <div>
              <dt>Total cost</dt>
              <dd>{fee === null ? "Not published" : <>{amountText(fee, currency)} · {percent}</>}</dd>
            </div>
            <div>
              <dt>Money arrives</dt>
              <dd>
                <span className={layout.deliverySticker} data-known={!gateway.settlement.startsWith("Not stated") || undefined}>
                  <Clock3 size={13} aria-hidden />{shortSettlement(gateway.settlement)}
                </span>
              </dd>
            </div>
          </dl>
          <div className={layout.selectedActions}>
            <a href={gateway.website} target="_blank" rel="noreferrer noopener" className={layout.providerAction}>Go to {gateway.name}<ArrowUpRight size={15} aria-hidden /></a>
          </div>
        </div>

        <div className={layout.selectedMeta}>
          {selected === best ? <span data-tone="accent">Highest payout</span> : null}
          {gateway.taxPct ? <span>{gateway.taxName} added to the fee</span> : null}
          {kyc?.review ? <span>{kyc.review}</span> : null}
        </div>
        {gateway.offer ? <p className={layout.warning}><Info size={14} aria-hidden />{gateway.offer}</p> : null}
        {rate?.plus ? <p className={layout.warning}><Info size={14} aria-hidden />Not included above: {rate.plus}.</p> : null}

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
              gatewayFees={<FeeLines row={selected} currency={currency} amount={amount} />}
              amount={amount}
              from={currency}
              to={currency}
              recipient={net}
              rate={net !== null && amount > 0 ? net / amount : null}
              midRate={1}
              complete
              receiveLabel="You receive"
              providerSlug={slug}
              providerName={gateway.name}
              journey={journeyFor(gateway.name, methodLabel(method, market), shortSettlement(gateway.settlement))}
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
            <>
              <dl className={layout.factList}>
                {methods.map((key) => (
                  <div key={key}>
                    <dt>{methodLabel(key, market)}</dt>
                    <dd>{gateway.rates[key] ? rateText(gateway.rates[key]!, currency) : "Not published"}</dd>
                  </div>
                ))}
                {rateLine && gateway.taxPct ? <div><dt>Tax on the fee</dt><dd>{gateway.taxPct}% {gateway.taxName}</dd></div> : null}
                <div><dt>Money arrives</dt><dd>{gateway.settlement}</dd></div>
                {gateway.payout ? <div><dt>Paying out</dt><dd>{gateway.payout}</dd></div> : null}
                {gateway.restriction ? <div><dt>Trading businesses</dt><dd>{gateway.restriction.text}</dd></div> : null}
              </dl>
              {gateway.note ? <p className={layout.detailIntro}>{gateway.note}</p> : null}
              {gateway.sources.map((url) => (
                <a key={url} className={layout.sourceLink} href={url} target="_blank" rel="noreferrer noopener">{sourceLabel(url)}<ArrowUpRight size={12} aria-hidden /></a>
              ))}
            </>
          )}
        </div>
      </aside>
    </div>
  );
}

/** Where the fee comes from: the published rate, then the tax on it. */
function FeeLines({ row, currency, amount }: { row: GatewayCost; currency: string; amount: number }) {
  const { gateway, rate, fee, tax } = row;
  const total = feeTotal(row);
  if (!rate || fee === null || total === null) return <p className={layout.contextEmpty}>{gateway.name} publishes no rate for this payment method. Ask them for a quote.</p>;
  return (
    <section className={styles.fees} aria-label="Fee on this payment">
      <h3>Fee on this payment</h3>
      <dl className={layout.factList}>
        <div><dt>{gateway.name} fee · {rateText(rate, currency)}</dt><dd>{amountText(fee, currency)}</dd></div>
        {tax ? <div><dt>{gateway.taxName} · {gateway.taxPct}% of the fee</dt><dd>{amountText(tax, currency)}</dd></div> : null}
        <div><dt>Total taken</dt><dd>{amountText(total, currency)} · {((total / amount) * 100).toFixed(2)}%</dd></div>
      </dl>
    </section>
  );
}

/** The three steps a payment takes, for the overview. */
function journeyFor(name: string, method: string, arrives: string): OverviewJourney {
  return {
    kind: "bank",
    heading: "How you get paid",
    requirementLabel: "Business account with the gateway",
    whereBadge: method,
    steps: [
      { title: "Customer pays", detail: `By ${method === "UPI" ? "UPI" : method.toLowerCase()} on your checkout`, icon: "phone" },
      { title: `${name} takes its fee`, detail: "The fee and any tax come out of the payment", icon: "provider", highlightProvider: true },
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
