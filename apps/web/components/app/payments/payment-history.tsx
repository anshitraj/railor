"use client";

import Link from "next/link";
import { useContext, useEffect, useState } from "react";

import {
  ArrowLeftRight,
  ArrowRight,
  ArrowUpRight,
  ChevronRight,
  Search,
  ChevronDown,
  Compass,
  FileText,
  History,
  Scale,
  Sparkles,
  Trash2,
  Users,
} from "lucide-react";
import {
  MAX_RECENT_HISTORY,
  clearResults,
  clearedThrough,
  mergeRecentHistory,
  readBrowserResults,
  type RecentHistoryItem,
  type RecentHistoryKind,
} from "../../../lib/recent-views";
import { HistoryScope } from "../result-history";
import { MetabolicLogo } from "../ask/metabolic-logo";
import { SundayLogo } from "../ask/sunday-logo";
import { ProviderLogo } from "../provider-logo";
import styles from "./payment-history.module.css";

export interface PaymentHistoryProps {
  children?: React.ReactNode;
  initialItems: RecentHistoryItem[];
}

const KIND_META: Record<RecentHistoryKind, { label: string; icon: typeof History }> = {
  price_check: { label: "Price check", icon: ArrowLeftRight },
  corridor: { label: "Why this route", icon: Compass },
  provider: { label: "Provider", icon: Scale },
  invoice: { label: "Transfer check", icon: FileText },
  payroll: { label: "Payroll", icon: Users },
  audit: { label: "Payment audit", icon: Scale },
  ask: { label: "Metabolic AI", icon: Sparkles },
  sunday: { label: "Sunday", icon: Sparkles },
};

function historyTime(iso: string, older: boolean, now: number) {
  const date = new Date(iso);
  const time = date.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
  if (!older) return time;
  const year = date.getFullYear() !== new Date(now).getFullYear() ? "numeric" : undefined;
  return date.toLocaleDateString("en-GB", { day: "numeric", month: "short", year }) + " · " + time;
}

function HistoryMark({ item }: { item: RecentHistoryItem }) {
  if (item.kind === "ask") return <MetabolicLogo size={34} />;
  if (item.kind === "sunday") return <SundayLogo size={34} />;
  if (item.providerSlug) {
    const name = item.providerName || (item.kind === "provider" ? item.title :
      item.kind === "price_check" ? item.subtitle.split(" · ")[0] : null) || item.providerSlug;
    return <ProviderLogo slug={item.providerSlug} name={name} size={34} />;
  }
  const Icon = KIND_META[item.kind]?.icon ?? History;
  return <Icon size={19} />;
}

export function PaymentHistory({ initialItems, children }: PaymentHistoryProps) {
  const [filter, setFilter] = useState("All");
  const [query, setQuery] = useState("");
  const [expanded, setExpanded] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [now, setNow] = useState<number | null>(null);
  const [browserItems, setBrowserItems] = useState<RecentHistoryItem[]>([]);

  const scope = useContext(HistoryScope);
  const [cutoff, setCutoff] = useState(0);
  useEffect(() => {
    function refresh() {
      setNow(Date.now());
      setBrowserItems(readBrowserResults(scope));
      setCutoff(clearedThrough(scope));
    }
    refresh();
    const timer = window.setInterval(() => setNow(Date.now()), 60000);
    window.addEventListener("storage", refresh);
    window.addEventListener("focus", refresh);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("storage", refresh);
      window.removeEventListener("focus", refresh);
    };
  }, [scope]);

  const items = mergeRecentHistory(browserItems, initialItems, MAX_RECENT_HISTORY)
    .filter(item => Date.parse(item.viewedAt) > cutoff);

  const handleClearLocal = () => {
    const through = Math.max(Date.now(), ...items.map(item => Date.parse(item.viewedAt)));
    clearResults(scope, through);
    setCutoff(through);
    setBrowserItems([]);
    setConfirm(false);
    setQuery("");
    setFilter("All");
  };

  const matches = items.filter(item => {
    const price = item.kind === "price_check" || item.kind === "provider";
    const included = filter === "All" || (filter === "Prices" && price)
      || (filter === "Workspace" && item.source === "workspace") || (filter === "Tools" && !price);
    const text = [item.title, item.subtitle, item.providerName, item.providerSlug, KIND_META[item.kind]?.label].join(" ");
    return included && text.toLowerCase().includes(query.trim().toLowerCase());
  });
  const first = matches[0];
  const today = new Date(now ?? 0);
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  const groups = new Map<string, RecentHistoryItem[]>();
  for (const item of matches.slice(0, expanded ? matches.length : 7)) {
    const date = new Date(item.viewedAt).toDateString();
    const day = !now ? "Recent" : date === today.toDateString() ? "Today" : date === yesterday.toDateString() ? "Yesterday" : "Earlier";
    if (!groups.has(day)) groups.set(day, []);
    groups.get(day)!.push(item);
  }

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <h1>History</h1>
        <p>Your last {MAX_RECENT_HISTORY} results across Railor.</p>
      </header>
      {children}
      <section className={styles.records} aria-label="Recent results">
        {items.length > 0 && <div className={styles.toolbar}>
          <div className={styles.filters} role="group" aria-label="Filter history">
            {["All", "Prices", "Tools", "Workspace"].map(name => (
              <button key={name} type="button" aria-pressed={filter === name}
                onClick={() => { setFilter(name); setExpanded(false); }}>{name}</button>
            ))}
          </div>
          <label className={styles.search}><Search size={16} aria-hidden />
            <input type="search" placeholder="Find in history" aria-label="Find in history" value={query}
              onChange={e => { setQuery(e.target.value); setExpanded(false); }} />
          </label>
          <button type="button" className={styles.clear} aria-expanded={confirm} onClick={() => setConfirm(!confirm)}>
            <Trash2 size={15} aria-hidden />Clear history
          </button>
        </div>}
        {confirm && <div className={styles.confirm} role="alert">
          <p>Clear history on this device? Saved records and conversations will stay available.</p>
          <button type="button" onClick={() => setConfirm(false)}>Cancel</button>
          <button type="button" onClick={handleClearLocal}>Clear on this device</button>
        </div>}
        <span className="sr-only" role="status">{matches.length} / {items.length} results</span>
        {[...groups].map(([day, rows]) => (
          <section key={day} className={styles.group}>
            <h2>{day}</h2>
            <ol>{rows.map(item => {
              const label = KIND_META[item.kind]?.label;
              const external = item.kind === "provider";
              return <li key={item.id}>
                <Link className={styles.row} data-first={item === first} href={item.href} prefetch={false}
                  target={external ? "_blank" : undefined} rel={external ? "noopener noreferrer" : undefined}>
                  <span className={styles.mark} data-kind={item.kind} data-logo={Boolean(item.providerSlug)} aria-hidden>
                    <HistoryMark item={item} />
                  </span>
                  <span className={styles.body}>
                    <strong title={item.title}>{item.title}</strong>
                    <small title={item.subtitle}>
                      {(item.kind === "ask" || item.kind === "sunday") && <b>{label} · </b>}
                      {item.subtitle}
                    </small>
                  </span>
                  <time dateTime={item.viewedAt} title={now ? new Date(item.viewedAt).toLocaleString() : undefined}>
                    {now ? historyTime(item.viewedAt, day === "Earlier", now) : null}
                  </time>
                  <span className={styles.go}>
                    <span>{external ? "Visit" : item.kind === "price_check" ? "Recheck" :
                      item.kind === "ask" || item.kind === "sunday" ? "View chat" :
                      item.source === "browser" && ["invoice","audit","payroll"].includes(item.kind) ? "Open tool" : "Open"}</span>
                    {external ? <ArrowUpRight size={17} /> : <ArrowRight size={17} />}
                  </span>
                </Link>
              </li>;
            })}</ol>
          </section>
        ))}
        {matches.length > 7 && <button type="button" className={styles.more} aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
          {expanded ? "Show less" : "Show " + (matches.length - 7) + " more"} <ChevronDown size={16} aria-hidden />
        </button>}
        {!matches.length && items.length > 0 && <div className={styles.empty}>
          <h3>No matching results</h3>
          <button type="button" className={styles.secondary} onClick={() => { setFilter("All"); setQuery(""); }}>Reset filters</button>
        </div>}
        {!items.length && (
          <div className={styles.empty}>
            <span className={styles.emptyIcon} aria-hidden="true">
              <History size={24} />
            </span>
            <h3>No results yet</h3>
            <p>
              Compare a transfer, ask Metabolic a question or import a document to get started.
            </p>
            <div className={styles.emptyActions}>
              <Link className={styles.primary} href="/app/prices">
                Compare prices <ArrowRight size={15} aria-hidden />
              </Link>
              <Link className={styles.secondary} href="/app/map">
                Explore 3D route map <ChevronRight size={14} aria-hidden />
              </Link>
            </div>
          </div>
        )}
      </section>
      <p className={styles.privacy}>Chat links and file summaries stay in this browser. Reopen a tool to check a file again.</p>
    </div>
  );
}
