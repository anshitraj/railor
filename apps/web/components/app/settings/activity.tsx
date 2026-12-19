"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ArrowDownLeft, ArrowRight, ArrowUpRight, CreditCard, ReceiptText } from "lucide-react";
import { currencyFlagCode, Flag } from "@railor/ui";
import { loadSettingsAlerts, loadTransactions } from "../../../app/app/settings/activity";
import { formatCents, parseWalletRange, WALLET_RANGES, type WalletRange } from "../../../lib/wallet-options";
import type { Plan } from "../../../lib/plans";
import { RateAlertButton } from "../../price/rate-alert-button";
import styles from "./settings.module.css";

function useActivity<T>(load: () => Promise<T>) {
  const [data, setData] = useState<T>();
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let current = true;
    setData(undefined);
    setFailed(false);
    load().then(value => { if (current) setData(value); }, () => { if (current) setFailed(true); });
    return () => { current = false; };
  }, [load, attempt]);
  const status = failed
    ? <div role="alert" className={styles.empty}>Couldn’t load this section.<button className={styles.buttonGhost} onClick={() => setAttempt(n => n + 1)}>Try again</button></div>
    : <div role="status" className={styles.empty}>Loading…</div>;
  return { data, setData, status };
}

function Currency({ code }: { code: string }) {
  const flag = currencyFlagCode(code);
  return <>{flag && <Flag code={flag} size={21} round />}{code}</>;
}

export function SettingsAlerts({ workspaceId, plan, email }: { workspaceId: string; plan: Plan; email: string }) {
  const [search, setSearch] = useState("");
  const [limit, setLimit] = useState(8);
  const { data: pairs, setData, status } = useActivity(useCallback(() => loadSettingsAlerts(workspaceId), [workspaceId]));
  if (!pairs) return status;
  const active = pairs.filter(pair => pair.alert).length;
  const terms = search.trim().toLowerCase().split(/\s+/);
  const matches = pairs.filter(pair => {
    const text = [pair.from, pair.to, pair.amount, pair.provider?.name].join(" ").toLowerCase();
    return terms.every(term => text.includes(term));
  });
  return <>
    <div className={styles.toolbar}>
      <strong aria-live="polite">{active} active {active === 1 ? "alert" : "alerts"}</strong>
      <Link className={styles.buttonGhost} href="/app/saved">Saved routes <ArrowUpRight size={15} aria-hidden /></Link>
    </div>
    {pairs.length > 8 && <input className={styles.search} type="search" placeholder="Find a currency or provider"
      aria-label="Find a currency or provider" value={search} onChange={e => { setSearch(e.target.value); setLimit(8); }} />}
    {pairs.length === 0 ? <div className={styles.empty}>
      <strong>No saved routes yet</strong>
      <span>Save a currency pair to set a target rate or schedule updates.</span>
      <Link className={styles.button} href="/app/prices">Compare a transfer</Link>
    </div> : matches.length === 0 ? <p className={styles.empty}>No matching routes</p> : <ul>
      {matches.slice(0, limit).map(pair => <li key={pair.id} className={styles.route}>
        <div>
          <strong><Currency code={pair.from} /> <ArrowRight size={15} aria-label="to" /> <Currency code={pair.to} /></strong>
          <small>{pair.amount.toLocaleString("en-US")} {pair.from}{pair.provider ? " · " + pair.provider.name : ""}</small>
        </div>
        <RateAlertButton pair={pair} plan={plan} email={email} onChange={(id, alert) =>
          setData(current => current?.map(item => item.id === id ? { ...item, alert } : item))} />
      </li>)}
    </ul>}
    {matches.length > limit && <button className={styles.buttonGhost} onClick={() => setLimit(n => n + 8)}>
      Show more routes ({matches.length - limit} left)
    </button>}
  </>;
}

const date = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "UTC" });

export function Transactions({ workspaceId }: { workspaceId: string }) {
  const [source, setSource] = useState<"wallet" | "plans">("wallet");
  const [range, setRange] = useState<WalletRange>("all");
  const [page, setPage] = useState(0);
  const { data, status } = useActivity(useCallback(() => loadTransactions(workspaceId, source, range, page), [workspaceId, source, range, page]));
  const wallet = source === "wallet";
  return <>
    <div className={styles.toolbar}>
      <div className={styles.tabs}>
        {(["wallet", "plans"] as const).map(key => <button key={key} aria-pressed={key === source}
          onClick={() => { setSource(key); setPage(0); }}>{key === "wallet" ? "Wallet" : "Plans"}</button>)}
      </div>
      <select aria-label="Date range" value={range} onChange={e => { setRange(parseWalletRange(e.target.value)); setPage(0); }}>
        {Object.entries(WALLET_RANGES).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
      </select>
    </div>
    {!data ? status : <>
      {data.entries.length ? <ul>
        {data.entries.map(entry => {
          const credited = wallet && entry.amountCents > 0;
          const Icon = !wallet ? CreditCard : credited ? ArrowDownLeft : ArrowUpRight;
          return <li key={entry.id} className={styles.transaction}>
            <span className={styles.linkIcon} aria-hidden><Icon size={18} /></span>
            <div><strong>{entry.label}</strong><small><time dateTime={entry.createdAt}>{date.format(new Date(entry.createdAt))} UTC</time></small></div>
            <div><strong className={credited && entry.status === "completed" ? styles.credit : undefined}>
              {"currency" in entry && entry.currency === "INR" ? `₹${(entry.amountCents / 100).toFixed(2)}` : formatCents(entry.amountCents, { signed: wallet })}</strong>
              <small data-status={entry.status}>{entry.status}</small></div>
          </li>;
        })}
      </ul> : <div className={styles.empty}><ReceiptText size={26} aria-hidden /><strong>No {wallet ? "wallet transactions" : "plan checkouts"} {range === "all" ? "yet" : "in this period"}</strong></div>}
      {(data.more || page > 0) && <div className={styles.toolbar}>
        <button className={styles.buttonGhost} disabled={!page} onClick={() => setPage(page - 1)}>Previous</button>
        <span aria-live="polite">Page {page + 1}</span>
        <button className={styles.buttonGhost} disabled={!data.more} onClick={() => setPage(page + 1)}>Next</button>
      </div>}
    </>}
  </>;
}
