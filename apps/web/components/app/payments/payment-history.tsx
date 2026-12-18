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
  invoice: { label: "Invoice route", icon: FileText },
  payroll: { label: "Payroll", icon: Users },
  audit: { label: "Payment audit", icon: Scale },
  ask: { label: "Metabolic AI", icon: Sparkles },
  sunday: { label: "Sunday", icon: Sparkles },
};

function formatRelativeTime(iso: string, now: number): string {
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return "";
  const diffSec = Math.max(0, Math.floor((now - ts) / 1000));
  if (diffSec < 60) return "Just now";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays < 7) return `${diffDays}d ago`;
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(ts));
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
      setBrowserItems(readBrowserResults(scope));
      setCutoff(clearedThrough(scope));
    }
    refresh();
    setNow(Date.now());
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
    const text = [item.title, item.subtitle, item.providerSlug, KIND_META[item.kind]?.label].join(" ");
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
              const Icon = KIND_META[item.kind]?.icon ?? History;
              const external = item.kind === "provider";
              return <li key={item.id}>
                <Link className={styles.row} data-first={item === first} href={item.href} prefetch={false}
                  target={external ? "_blank" : undefined} rel={external ? "noopener noreferrer" : undefined}>
                  <span className={styles.mark} data-kind={item.kind} aria-hidden>
                    {item.providerSlug ? <ProviderLogo slug={item.providerSlug} name={item.title} size={24} /> : <Icon size={19} />}
                  </span>
                  <span className={styles.body}><strong>{item.title}</strong><small>{item.subtitle}</small></span>
                  <time dateTime={item.viewedAt} title={now ? new Date(item.viewedAt).toLocaleString() : undefined}>
                    {now ? formatRelativeTime(item.viewedAt, now) : null}
                  </time>
                  <span className={styles.go}>
                    {item === first && <span>{external ? "Visit" : item.source === "browser" && ["invoice","audit","payroll"].includes(item.kind) ? "Open tool" : "Resume"}</span>}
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
