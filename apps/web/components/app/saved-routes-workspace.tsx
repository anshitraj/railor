"use client";

import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import {
  ArrowRight,
  ArrowUpRight,
  BellRing,
  Bookmark,
  Check,
  Loader2,
  Mail,
  Plus,
  Search,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { Flag, currencyFlagCode } from "@railor/ui";
import { removePriceAlert, removePricePair, savePricePair } from "../../app/app/prices/actions";
import { formatCurrencyMoney, formatCurrencyRate } from "../../lib/format-provider-facts";
import { PLAN_LIMITS, PLAN_PRICES, nextPlanFor, planName, type Plan } from "../../lib/plans";
import { describeAlert } from "../../lib/rate-alert-label";
import type { SavedPair } from "../../lib/saved-pairs";
import { savedTransferHref } from "../../lib/saved-transfer";
import { CurrencyLogo } from "../marketing/currency-logo";
import { RateAlertButton } from "../price/rate-alert-button";
import { toast } from "../toast";
import { ProviderLogo } from "./provider-logo";
import styles from "./saved.module.css";

const EASE = [0.22, 1, 0.36, 1] as const;

export interface SuggestedCorridor {
  from: string;
  to: string;
  amount: number;
  label: string;
}

export interface SavedRoutesWorkspaceProps {
  initialPairs: SavedPair[];
  plan: Plan;
  limits: { savedPairs: number; rateAlerts: number };
  email: string;
  liveRates: Record<string, number>;
  suggestedCorridors: SuggestedCorridor[];
}

type FilterMode = "all" | "alerts" | "providers";

function Mark({ code, size = 30 }: { code: string; size?: number }) {
  const flag = currencyFlagCode(code);
  return flag ? <Flag code={flag} size={size} round /> : <CurrencyLogo symbol={code} size={size} />;
}

function ago(iso: string) {
  const days = Math.floor((Date.now() - Date.parse(iso)) / 86_400_000);
  return days <= 0 ? "Saved today" : days === 1 ? "Saved yesterday" : `Saved ${days}d ago`;
}

export function SavedRoutesWorkspace({
  initialPairs,
  plan,
  limits,
  email,
  liveRates,
  suggestedCorridors,
}: SavedRoutesWorkspaceProps) {
  const reduce = useReducedMotion();
  const [pairs, setPairs] = useState<SavedPair[]>(initialPairs);
  const [filter, setFilter] = useState<FilterMode>("all");
  const [query, setQuery] = useState("");
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [, start] = useTransition();

  const savedCount = pairs.length;
  const alertCount = pairs.filter((pair) => Boolean(pair.alert)).length;
  const pinnedCount = pairs.filter((pair) => Boolean(pair.provider)).length;
  const upgradePlan = nextPlanFor(plan, "rateAlerts");

  const savedPct = limits.savedPairs > 0 ? Math.min(100, Math.round((savedCount / limits.savedPairs) * 100)) : 0;
  const alertPct = limits.rateAlerts > 0 ? Math.min(100, Math.round((alertCount / limits.rateAlerts) * 100)) : 0;

  const filteredPairs = useMemo(() => {
    const q = query.trim().toLowerCase();
    return pairs.filter((pair) => {
      if (filter === "alerts" && !pair.alert) return false;
      if (filter === "providers" && !pair.provider) return false;
      if (!q) return true;
      const haystack = `${pair.from} ${pair.to} ${pair.provider?.name ?? ""} ${pair.provider?.slug ?? ""}`.toLowerCase();
      return haystack.includes(q);
    });
  }, [pairs, filter, query]);

  const unsavedSuggestions = useMemo(
    () =>
      suggestedCorridors.filter(
        (item) => !pairs.some((pair) => !pair.provider && pair.from === item.from && pair.to === item.to),
      ),
    [suggestedCorridors, pairs],
  );

  const remove = (pair: SavedPair) =>
    start(async () => {
      const result = await removePricePair(pair.id);
      if (result.ok) {
        setPairs((current) => current.filter((item) => item.id !== pair.id));
        toast.success(`${pair.from} → ${pair.to} removed`);
      } else {
        toast.error("Couldn’t remove route", "Try again in a moment.");
      }
    });

  const unsubscribe = (pair: SavedPair) =>
    start(async () => {
      const result = await removePriceAlert(pair.id);
      if (!result.ok) {
        toast.error("Couldn’t unsubscribe", "Try again in a moment.");
        return;
      }
      setPairs((current) => current.map((item) => (item.id === pair.id ? { ...item, alert: undefined } : item)));
      toast.success("Unsubscribed", `No more rate emails for ${pair.from} → ${pair.to}.`);
    });

  const quickSave = (corridor: SuggestedCorridor) => {
    const key = `${corridor.from}:${corridor.to}`;
    setSavingKey(key);
    start(async () => {
      try {
        const result = await savePricePair({
          from: corridor.from,
          to: corridor.to,
          amount: corridor.amount,
        });
        if (!result.ok) {
          toast.error("Couldn’t save route", result.error);
          return;
        }
        setPairs((current) => {
          const exists = current.some((item) => item.id === result.pair.id);
          return exists ? current : [result.pair, ...current];
        });
        toast.success(`Saved ${corridor.from} → ${corridor.to}`, "Pinned to your watchlist for 1-click re-quotes.");
      } finally {
        setSavingKey(null);
      }
    });
  };

  const cadenceSummary =
    plan === "free"
      ? "Weekly & target-rate triggers"
      : plan === "plus"
        ? "Weekly, smart & target-rate"
        : "Daily, weekly, smart & target-rate";

  return (
    <div className={styles.workspace}>
      <motion.header
        className={styles.workspaceHead}
        initial={reduce ? false : { opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.24, ease: EASE }}
      >
        <div className={styles.headTitleBlock}>
          <span className={styles.eyebrowPill}>
            <span className={styles.liveDot} aria-hidden />
            Watchlist &amp; Rate Alerts
          </span>
          <h1>Saved routes</h1>
          <p>Track key FX corridors, re-check live provider payouts in one click, and automate email rate alerts.</p>
        </div>
        <div className={styles.headActions}>
          <Link href="/app/search" className={styles.secondaryBtn}>
            Explore routes
          </Link>
          <Link href="/app/prices" className={styles.primaryBtn}>
            <Plus size={15} aria-hidden />
            New comparison
          </Link>
        </div>
      </motion.header>

      <section className={styles.kpiGrid} aria-label="Watchlist quotas">
        <motion.div
          className={styles.kpiCard}
          initial={reduce ? false : { opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.24, delay: reduce ? 0 : 0.04, ease: EASE }}
        >
          <span className={styles.kpiLabel}>Saved routes</span>
          <strong className={styles.kpiValue}>
            {savedCount} <small>/ {limits.savedPairs}</small>
          </strong>
          <div className={styles.kpiMeter} aria-hidden>
            <span style={{ width: `${Math.max(savedPct, savedCount > 0 ? 4 : 0)}%` }} />
          </div>
          <span className={styles.kpiFoot}>
            {planName(plan)} plan{pinnedCount > 0 ? ` · ${pinnedCount} provider-pinned` : ""}
          </span>
        </motion.div>

        <motion.div
          className={styles.kpiCard}
          initial={reduce ? false : { opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.24, delay: reduce ? 0 : 0.08, ease: EASE }}
        >
          <span className={styles.kpiLabel}>Active email alerts</span>
          <strong className={styles.kpiValue}>
            {alertCount} <small>/ {limits.rateAlerts}</small>
          </strong>
          <div className={styles.kpiMeter} data-tone="accent" aria-hidden>
            <span style={{ width: `${Math.max(alertPct, alertCount > 0 ? 6 : 0)}%` }} />
          </div>
          <span className={styles.kpiFoot}>{cadenceSummary}</span>
        </motion.div>

        <motion.div
          className={styles.kpiCard}
          initial={reduce ? false : { opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.24, delay: reduce ? 0 : 0.12, ease: EASE }}
        >
          <span className={styles.kpiLabel}>Alert delivery</span>
          <div className={styles.kpiInbox}>
            <Mail size={14} aria-hidden />
            <span title={email}>{email}</span>
          </div>
          {upgradePlan ? (
            <Link href="/app/upgrade" className={styles.kpiUpgradeLink}>
              <Sparkles size={13} aria-hidden />
              <span>
                Unlock {PLAN_LIMITS[upgradePlan].rateAlerts} alerts · ${PLAN_PRICES[upgradePlan].monthlyUsd}/mo
              </span>
              <ArrowRight size={13} aria-hidden />
            </Link>
          ) : (
            <span className={styles.kpiFoot}>
              <Check size={12} aria-hidden /> Active {planName(plan)} plan
            </span>
          )}
        </motion.div>
      </section>

      {pairs.length === 0 ? (
        <motion.section
          className={styles.emptyHero}
          aria-label="Start your watchlist"
          initial={reduce ? false : { opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.26, delay: reduce ? 0 : 0.14, ease: EASE }}
        >
          <div className={styles.emptyHeroMain}>
            <div className={styles.emptyFlags} aria-hidden>
              <span className={styles.emptyPairBadge}>
                <Mark code="USD" size={24} />
                <Mark code="INR" size={24} />
              </span>
              <span className={styles.emptyPairBadge}>
                <Mark code="GBP" size={24} />
                <Mark code="INR" size={24} />
              </span>
              <span className={styles.emptyPairBadge}>
                <Mark code="USD" size={24} />
                <Mark code="EUR" size={24} />
              </span>
            </div>
            <div>
              <h2>Start your FX watchlist</h2>
              <p>
                Bookmark any currency pair or provider corridor to re-run live fee &amp; FX quotes with one click and catch
                favorable rate moves by email.
              </p>
              <div className={styles.emptyFeatures}>
                <span>1-click live re-quotes</span>
                <span>Target-rate email alerts</span>
                <span>Provider corridor bookmarks</span>
              </div>
            </div>
          </div>
          <Link href="/app/prices" className={styles.primaryBtn}>
            Compare a pair <ArrowRight size={15} aria-hidden />
          </Link>
        </motion.section>
      ) : (
        <section className={styles.watchlistCard} aria-label="Saved corridors">
          <div className={styles.toolbar}>
            <div className={styles.filterTabs} role="tablist" aria-label="Filter saved routes">
              {(
                [
                  ["all", `All (${savedCount})`],
                  ["alerts", `Alerts active (${alertCount})`],
                  ["providers", `Provider-pinned (${pinnedCount})`],
                ] as const
              ).map(([value, label]) => {
                const active = filter === value;
                return (
                  <button
                    key={value}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    className={styles.filterTab}
                    onClick={() => setFilter(value)}
                  >
                    {active ? (
                      <motion.span
                        layoutId="saved-filter-tab"
                        className={styles.filterTabActive}
                        transition={reduce ? { duration: 0 } : { type: "spring", stiffness: 520, damping: 38 }}
                      />
                    ) : null}
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>

            <label className={styles.searchBox}>
              <Search size={14} aria-hidden />
              <input
                type="search"
                aria-label="Filter saved routes"
                placeholder="Filter currency or provider…"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
              {query ? (
                <button type="button" aria-label="Clear filter" onClick={() => setQuery("")}>
                  <X size={13} aria-hidden />
                </button>
              ) : null}
            </label>
          </div>

          {filteredPairs.length === 0 ? (
            <div className={styles.filteredEmpty}>
              <Bookmark size={18} aria-hidden />
              <p>No saved routes match your current filter.</p>
              <button
                type="button"
                onClick={() => {
                  setFilter("all");
                  setQuery("");
                }}
              >
                Reset filters
              </button>
            </div>
          ) : (
            <ul className={styles.routeList}>
              <AnimatePresence initial={false}>
                {filteredPairs.map((pair, index) => {
                  const rateKey = `${pair.from}:${pair.to}`;
                  const mid = liveRates[rateKey];
                  const formattedAmount = formatCurrencyMoney(pair.amount, pair.from, { trimZeroCents: true });
                  return (
                    <motion.li
                      key={pair.id}
                      layout={!reduce}
                      initial={reduce ? false : { opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, x: -12, transition: { duration: 0.16 } }}
                      transition={{ duration: 0.24, ease: EASE, delay: Math.min(index, 6) * 0.03 }}
                    >
                      <div className={styles.routeCard}>
                        <Link href={savedTransferHref(pair)} className={styles.routeMain} prefetch={false}>
                          <span className={styles.marks}>
                            {pair.provider ? (
                              <ProviderLogo slug={pair.provider.slug} name={pair.provider.name} size={36} />
                            ) : (
                              <>
                                <Mark code={pair.from} size={32} />
                                <Mark code={pair.to} size={32} />
                              </>
                            )}
                          </span>
                          <span className={styles.routeInfo}>
                            <span className={styles.routeTitleRow}>
                              <strong>
                                {pair.from} <span aria-hidden>→</span>
                                <span className="sr-only">to</span> {pair.to}
                              </strong>
                              {pair.provider ? <span className={styles.providerBadge}>{pair.provider.name}</span> : null}
                              <span className={styles.amountBadge}>{formattedAmount}</span>
                            </span>
                            <span className={styles.routeMetaRow}>
                              {mid ? (
                                <span className={styles.liveRateChip}>
                                  <i aria-hidden />
                                  1 {pair.from} = {formatCurrencyRate(mid, pair.to)} mid
                                </span>
                              ) : null}
                              <span>{ago(pair.createdAt)}</span>
                              {pair.alert ? (
                                <span className={styles.alertTag}>
                                  <BellRing size={11} aria-hidden />
                                  {describeAlert(pair.alert)}
                                </span>
                              ) : null}
                            </span>
                          </span>
                        </Link>

                        <div className={styles.routeActions}>
                          <Link href={savedTransferHref(pair)} className={styles.compareBtn} prefetch={false}>
                            Compare <ArrowRight size={13} aria-hidden />
                          </Link>
                          <RateAlertButton
                            pair={pair}
                            compact
                            plan={plan}
                            email={email}
                            bestRate={mid ?? null}
                            onChange={(id, alert) =>
                              setPairs((current) => current.map((item) => (item.id === id ? { ...item, alert } : item)))
                            }
                          />
                          {pair.alert ? (
                            <button type="button" className={styles.unsubscribe} onClick={() => unsubscribe(pair)}>
                              Unsubscribe
                            </button>
                          ) : null}
                          <button
                            type="button"
                            className={styles.remove}
                            onClick={() => remove(pair)}
                            aria-label={`Remove ${pair.from} to ${pair.to}${pair.provider ? ` with ${pair.provider.name}` : ""}`}
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </div>
                    </motion.li>
                  );
                })}
              </AnimatePresence>
            </ul>
          )}
        </section>
      )}

      {unsavedSuggestions.length > 0 && savedCount < limits.savedPairs ? (
        <motion.section
          className={styles.quickAddCard}
          aria-label="Quick-add popular corridors"
          initial={reduce ? false : { opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.26, delay: reduce ? 0 : 0.18, ease: EASE }}
        >
          <div className={styles.quickHead}>
            <div>
              <h2>Popular corridors · Quick-add</h2>
              <p>Pin a route in one click with live mid-market benchmarks.</p>
            </div>
            <Link href="/app/prices" className={styles.quickBrowseLink}>
              Custom pair <ArrowUpRight size={13} aria-hidden />
            </Link>
          </div>
          <div className={styles.quickGrid}>
            {unsavedSuggestions.slice(0, 6).map((corridor) => {
              const key = `${corridor.from}:${corridor.to}`;
              const mid = liveRates[key];
              const isSaving = savingKey === key;
              return (
                <div key={key} className={styles.quickItem}>
                  <div className={styles.quickTop}>
                    <span className={styles.marks}>
                      <Mark code={corridor.from} size={26} />
                      <Mark code={corridor.to} size={26} />
                    </span>
                    <div className={styles.quickTitle}>
                      <strong>
                        {corridor.from} → {corridor.to}
                      </strong>
                      <span>
                        {corridor.label} · {formatCurrencyMoney(corridor.amount, corridor.from, { trimZeroCents: true })}
                      </span>
                    </div>
                  </div>
                  <div className={styles.quickBottom}>
                    {mid ? (
                      <span className={styles.quickRate}>
                        <i aria-hidden />1 {corridor.from} = {formatCurrencyRate(mid, corridor.to)}
                      </span>
                    ) : (
                      <Link href={`/app/prices?from=${corridor.from}&to=${corridor.to}&amount=${corridor.amount}`} className={styles.quickRateLink}>
                        Live quote <ArrowUpRight size={12} aria-hidden />
                      </Link>
                    )}
                    <button
                      type="button"
                      disabled={Boolean(savingKey)}
                      onClick={() => quickSave(corridor)}
                      className={styles.quickSaveBtn}
                    >
                      {isSaving ? <Loader2 size={13} className="animate-spin" aria-hidden /> : <Plus size={13} aria-hidden />}
                      <span>{isSaving ? "Saving…" : "Save"}</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </motion.section>
      ) : null}
    </div>
  );
}
