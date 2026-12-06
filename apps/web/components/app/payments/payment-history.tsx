"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import {
  ArrowLeftRight,
  ArrowRight,
  Bookmark,
  ChevronRight,
  Clock3,
  Compass,
  FileText,
  Globe2,
  History,
  LayoutDashboard,
  LockKeyhole,
  Scale,
  Sparkles,
  Trash2,
  Users,
} from "lucide-react";
import {
  MAX_RECENT_HISTORY,
  clearBrowserRecentViews,
  mergeRecentHistory,
  readBrowserRecentViews,
  type RecentHistoryItem,
  type RecentHistoryKind,
} from "../../../lib/recent-views";
import { ProviderLogo } from "../provider-logo";
import styles from "./payment-history.module.css";

export interface PaymentHistoryProps {
  initialItems: RecentHistoryItem[];
}

const KIND_META: Record<RecentHistoryKind, { label: string; icon: typeof History }> = {
  price_check: { label: "Price check", icon: ArrowLeftRight },
  corridor: { label: "Why this route", icon: Compass },
  provider: { label: "Provider", icon: Scale },
  map: { label: "Route map", icon: Globe2 },
  compare: { label: "Compare", icon: Scale },
  invoice: { label: "Invoice route", icon: FileText },
  payroll: { label: "Payroll", icon: Users },
  saved: { label: "Saved", icon: Bookmark },
  ask: { label: "Ask Metabolic", icon: Sparkles },
  workspace: { label: "Workspace", icon: LayoutDashboard },
};

function formatRelativeTime(iso: string): string {
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return "";
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return "Just now";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays < 7) return `${diffDays}d ago`;
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(ts));
}

export function PaymentHistory({ initialItems }: PaymentHistoryProps) {
  const reduce = useReducedMotion();
  const [browserItems, setBrowserItems] = useState<RecentHistoryItem[]>([]);

  useEffect(() => {
    setBrowserItems(readBrowserRecentViews());
  }, []);

  const items = mergeRecentHistory(browserItems, initialItems, MAX_RECENT_HISTORY);

  const handleClearLocal = () => {
    clearBrowserRecentViews();
    setBrowserItems([]);
  };

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <p className="product-eyebrow">Activity / History</p>
        <h1>History</h1>
        <p>Pick up right where you left off — showing only the last {MAX_RECENT_HISTORY} things you viewed across Railor.</p>
      </header>

      {/* Clear Notice: Live Payments Currently Disabled */}
      <motion.section
        className={styles.disabledBanner}
        aria-label="Live payments status"
        initial={reduce ? false : { opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: reduce ? 0 : 0.24 }}
      >
        <div className={styles.disabledIcon} aria-hidden="true">
          <LockKeyhole size={19} />
        </div>
        <div className={styles.disabledCopy}>
          <div className={styles.disabledTitleRow}>
            <h2>Live payments are currently disabled</h2>
            <span className={styles.disabledPill}>Payments paused</span>
          </div>
          <p>
            Direct live payment execution is turned off right now. Your recent activity below tracks the last {MAX_RECENT_HISTORY} price checks, providers, and routes you viewed instead of live payouts.
          </p>
        </div>
        <div className={styles.disabledActions}>
          <Link href="/app/prices" className={styles.bannerPrimary}>
            Compare prices <ArrowRight size={14} aria-hidden />
          </Link>
          <Link href="/app/corridors" className={styles.bannerSecondary}>
            Why this route
          </Link>
        </div>
      </motion.section>

      <div className={styles.mainGrid}>
        {/* Last 10 Recently Viewed Items */}
        <section className={styles.records} aria-label="Last 10 viewed items">
          <div className={styles.listHeading}>
            <div className={styles.listHeadingLeft}>
              <h2>Recently viewed</h2>
              <span className={styles.countChip}>
                {items.length} / {MAX_RECENT_HISTORY}
              </span>
            </div>
            {browserItems.length > 0 ? (
              <button type="button" className={styles.clearBtn} onClick={handleClearLocal}>
                <Trash2 size={13} aria-hidden />
                Clear recent views
              </button>
            ) : null}
          </div>

          {items.length > 0 ? (
            <ol className={styles.historyList}>
              {items.map((item, idx) => {
                const meta = KIND_META[item.kind] ?? KIND_META.workspace;
                const Icon = meta.icon;
                return (
                  <motion.li
                    key={item.id}
                    initial={reduce ? false : { opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: reduce ? 0 : 0.2, delay: reduce ? 0 : idx * 0.03 }}
                  >
                    <Link href={item.href} className={styles.historyRow}>
                      <span className={styles.historyIndex} aria-hidden="true">
                        {idx + 1}
                      </span>
                      <span className={styles.itemMark} data-kind={item.kind}>
                        {item.providerSlug ? (
                          <ProviderLogo slug={item.providerSlug} name={item.title} size={26} />
                        ) : (
                          <Icon size={16} aria-hidden />
                        )}
                      </span>
                      <span className={styles.itemBody}>
                        <span className={styles.itemTopLine}>
                          <strong>{item.title}</strong>
                          <span className={styles.kindChip} data-kind={item.kind}>
                            {meta.label}
                          </span>
                        </span>
                        <small>{item.subtitle}</small>
                      </span>
                      <span className={styles.itemRight}>
                        <time dateTime={item.viewedAt} suppressHydrationWarning>
                          <Clock3 size={12} aria-hidden />
                          {formatRelativeTime(item.viewedAt)}
                        </time>
                        <ChevronRight size={15} className={styles.rowArrow} aria-hidden />
                      </span>
                    </Link>
                  </motion.li>
                );
              })}
            </ol>
          ) : (
            <div className={styles.empty}>
              <span className={styles.emptyIcon} aria-hidden="true">
                <History size={24} />
              </span>
              <h3>Nothing viewed yet</h3>
              <p>
                As you check live prices, inspect providers, or analyze company routes, the last {MAX_RECENT_HISTORY} items you visit will automatically appear here.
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

        {/* Compact Status Sidebar */}
        <aside className={styles.aside} aria-label="History and payments status">
          <section className={styles.statusCard}>
            <div className={styles.statusHead}>
              <span className={styles.statusDot} aria-hidden />
              <h2>Payments status</h2>
              <span className={styles.statusTag}>Disabled</span>
            </div>
            <p>
              Live money movement is currently disabled on Railor. All research, rate comparison, KYC, delivery, and corridor tools remain fully active.
            </p>
            <ul className={styles.availableList}>
              <li>Live FX &amp; stablecoin rate comparison</li>
              <li>Corporate route feasibility (“Why this route”)</li>
              <li>3D global corridor map &amp; KYC checklists</li>
            </ul>
          </section>

          <section className={styles.infoCard}>
            <h2>
              <History size={15} aria-hidden />
              Last {MAX_RECENT_HISTORY} items only
            </h2>
            <p>
              History stays focused on your latest {MAX_RECENT_HISTORY} views — older entries automatically roll off as you explore new corridors and providers.
            </p>
          </section>
        </aside>
      </div>
    </div>
  );
}
