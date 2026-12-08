"use client";

import Link from "next/link";
import { useState } from "react";
import { AlertTriangle, ArrowUpRight, Lock } from "lucide-react";
import {
  compareGateways,
  GATEWAY_MARKETS,
  GATEWAYS,
  GATEWAYS_CHECKED,
  methodLabel,
  rateText,
  RBI_ALERT_LIST,
  type GatewayMarket,
  type GatewayMethod,
} from "../../lib/gateways";
import styles from "./gateway-compare.module.css";

const amountText = (value: number, currency: string) =>
  new Intl.NumberFormat(currency === "INR" ? "en-IN" : "en-US", { style: "currency", currency, maximumFractionDigits: Number.isInteger(value) ? 0 : 2 }).format(value);

const checkedOn = new Date(`${GATEWAYS_CHECKED}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

const marketFor = (country: string | null | undefined): GatewayMarket =>
  country && country.toUpperCase() in GATEWAY_MARKETS ? (country.toUpperCase() as GatewayMarket) : "IN";

/** What each gateway takes from one payment, what reaches the merchant and when. */
export function GatewayCompare({ country }: { country?: string | null }) {
  const [market, setMarket] = useState<GatewayMarket>(() => marketFor(country));
  const [method, setMethod] = useState<GatewayMethod>(GATEWAY_MARKETS[marketFor(country)].methods[0]!);
  const [amountInput, setAmountInput] = useState(String(GATEWAY_MARKETS[marketFor(country)].amounts[1]));
  const [trading, setTrading] = useState(false);
  const { currency, methods, amounts } = GATEWAY_MARKETS[market];
  const amount = Number(amountInput) > 0 ? Number(amountInput) : 0;
  const rows = compareGateways(market, method, amount);

  const pickMarket = (next: GatewayMarket) => {
    setMarket(next);
    setMethod(GATEWAY_MARKETS[next].methods[0]!);
    setAmountInput(String(GATEWAY_MARKETS[next].amounts[1]));
  };

  return (
    <section className={styles.wrap} aria-label="Payment gateway comparison">
      <div className={styles.controls}>
        <fieldset>
          <legend>Where your customers pay</legend>
          {(Object.keys(GATEWAY_MARKETS) as GatewayMarket[]).map((key) => (
            <button key={key} type="button" aria-pressed={key === market} onClick={() => pickMarket(key)}>{GATEWAY_MARKETS[key].label}</button>
          ))}
        </fieldset>
        <fieldset>
          <legend>How they pay</legend>
          {methods.map((key) => (
            <button key={key} type="button" aria-pressed={key === method} onClick={() => setMethod(key)}>{methodLabel(key, market)}</button>
          ))}
        </fieldset>
        <fieldset>
          <legend>One payment of</legend>
          {amounts.map((value) => (
            <button key={value} type="button" aria-pressed={value === amount} onClick={() => setAmountInput(String(value))}>{amountText(value, currency)}</button>
          ))}
          <label className={styles.amount}>
            <span>{currency}</span>
            <input inputMode="decimal" aria-label={`Payment amount in ${currency}`} value={amountInput} onChange={(event) => setAmountInput(event.target.value.replace(/[^\d.]/g, "").slice(0, 10))} />
          </label>
        </fieldset>
        <label className={styles.toggle}>
          <input type="checkbox" checked={trading} onChange={(event) => setTrading(event.target.checked)} />
          My business is trading, forex or a prop firm
        </label>
      </div>

      {trading ? (
        <div className={styles.warning} role="note">
          <AlertTriangle size={18} aria-hidden />
          <p>
            Many gateways refuse or restrict these businesses, whatever the price below. Check each rule before you apply.
            {market === "IN" ? <> {RBI_ALERT_LIST.text} <a href={RBI_ALERT_LIST.url} target="_blank" rel="noreferrer noopener">RBI list</a></> : null}
          </p>
        </div>
      ) : null}

      <p className={styles.fine}><Link href="/app/compare?type=gateways">Compare two gateways side by side and share it</Link></p>

      <ul className={styles.rows}>
        {rows.map(({ gateway, rate, fee, tax, net }) => (
          <li key={gateway.id} data-banned={(trading && gateway.restriction?.level === "banned") || undefined}>
            <div className={styles.head}>
              <h3>
                <a href={gateway.website} target="_blank" rel="noreferrer noopener">{gateway.name}<ArrowUpRight size={13} aria-hidden /></a>
              </h3>
              {gateway.kind === "merchant_of_record" ? <span className={styles.tag}>Merchant of record</span> : null}
            </div>
            <div className={styles.figures}>
              <p><span>You receive</span><strong>{net === null ? "Not published" : amountText(net, currency)}</strong>{rate?.plus && net !== null ? <small>before {rate.plus}</small> : null}</p>
              <p><span>Fee</span><strong>{fee === null ? "—" : amountText(fee + (tax ?? 0), currency)}</strong>{rate ? <small>{rateText(rate, currency)}{gateway.taxPct ? ` + ${gateway.taxPct}% ${gateway.taxName} on the fee` : ""}</small> : null}</p>
              <p><span>Money arrives</span><strong>{gateway.settlement}</strong></p>
            </div>
            {gateway.payout ? <p className={styles.note}>Paying out: {gateway.payout}</p> : null}
            {gateway.offer ? <p className={styles.offer}>{gateway.offer}</p> : null}
            {gateway.note ? <p className={styles.note}>{gateway.note}</p> : null}
            {trading ? (
              <p className={styles.rule}>
                {gateway.restriction ? <>{gateway.restriction.text} <a href={gateway.restriction.url} target="_blank" rel="noreferrer noopener">Rule</a></> : "Its rule for trading businesses has not been checked. Ask before applying."}
              </p>
            ) : null}
            <p className={styles.sources}>
              Source{gateway.sources.length > 1 ? "s" : ""}:{" "}
              {gateway.sources.map((url, index) => (
                <a key={url} href={url} target="_blank" rel="noreferrer noopener">{new URL(url).hostname.replace(/^www\./, "")}{index < gateway.sources.length - 1 ? ", " : ""}</a>
              ))}
            </p>
          </li>
        ))}
      </ul>
      <p className={styles.fine}>
        Published list rates, read on {checkedOn}. Offers, volume discounts, your business type and your contract change them, and Railor has not tested any gateway. Nobody pays to be listed or to rank higher.
      </p>
    </section>
  );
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
