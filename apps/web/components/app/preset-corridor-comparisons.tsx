"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, ChevronDown, RotateCcw, Scale, Search } from "lucide-react";
import type { PriceCheckResult } from "@railor/core";
import { Flag } from "@railor/ui";
import {
  PRESET_COMPARISONS,
  computeRateMarkupPct,
  formatFeeAmountCell,
  paymentMethodLabel,
  pickTopComparisonRows,
  presetPricesQuery,
  type PresetComparison,
  type PresetRegion,
} from "../../lib/compare-presets";
import { currencySymbol, formatCurrencyMoney } from "../../lib/format-provider-facts";
import { approxDelivery, shortApproxDelivery } from "../../lib/price-display";
import { goHref } from "../../lib/provider-go";
import { ProviderLogo } from "./provider-logo";
import { ProviderWordmark } from "./provider-wordmark";
import styles from "./route-comparison.module.css";

const REGION_TABS: Array<{ value: PresetRegion; label: string }> = [
  { value: "all", label: `All (${PRESET_COMPARISONS.length})` },
  { value: "from-india", label: "From India" },
  { value: "to-india", label: "To India" },
  { value: "us-europe", label: "US & Europe" },
  { value: "global", label: "Global" },
];

type CacheEntry =
  | { status: "loading" }
  | { status: "ready"; data: PriceCheckResult }
  | { status: "error" };

function formatMidRate(from: string, to: string, rate: number | null | undefined): string {
  if (!rate || !Number.isFinite(rate) || rate <= 0) return "Live check";
  const fromSym = currencySymbol(from);
  const toSym = currencySymbol(to);
  const formattedRate = rate.toLocaleString("en-US", {
    minimumFractionDigits: rate < 1 ? 7 : 4,
    maximumFractionDigits: rate < 1 ? 7 : 4,
  });
  return `${fromSym}1 = ${toSym}${formattedRate}`;
}

function formatFxRate(rate: number | null): string {
  if (rate === null || !Number.isFinite(rate) || rate <= 0) return "Quote at provider";
  return rate.toLocaleString("en-US", {
    minimumFractionDigits: rate < 1 ? 7 : 4,
    maximumFractionDigits: rate < 1 ? 7 : 4,
  });
}

function formatDeliveryCell(raw: string | null): string {
  if (!raw) return "Check at provider";
  const short = shortApproxDelivery(raw).replace(/\s*\(approx\)/gi, "").trim();
  return short || approxDelivery(raw);
}

export function PresetCorridorComparisons({
  initialRates,
  onInspectMatchup,
}: {
  initialRates?: Record<string, number>;
  onInspectMatchup?: (providers: [string, string], fromCountry: string, toCountry: string) => void;
}) {
  // Only load the preset rates when this board is actually mounted.
  const [rates, setRates] = useState(initialRates ?? {});
  useEffect(() => {
    if (initialRates) return;
    const controller = new AbortController();
    void fetch("/api/prices/ticker?set=compare", { signal: controller.signal })
      .then(async res => res.ok ? await res.json() as { rates: Array<{ from: string; to: string; rate: number }> } : null)
      .then(body => {
        if (body && !controller.signal.aborted) setRates(Object.fromEntries(body.rates.map(r => [r.from + ":" + r.to, r.rate])));
      })
      .catch(() => { /* Expanded comparisons also supply their own reference rate. */ });
    return () => controller.abort();
  }, [initialRates]);
  const [region, setRegion] = useState<PresetRegion>("all");
  const [query, setQuery] = useState("");
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);
  // Wide screens open the first corridor as an example. Phones start closed: no live call, no tall table.
  useEffect(() => {
    if (window.matchMedia("(min-width: 721px)").matches) setExpandedId(PRESET_COMPARISONS[0]?.id ?? null);
  }, []);
  const [retryNonce, setRetryNonce] = useState(0);
  const [cache, setCache] = useState<Record<string, CacheEntry>>({});
  const cacheRef = useRef<Record<string, CacheEntry>>({});
  cacheRef.current = cache;

  const visible = useMemo(() => {
    const clean = query.trim().toUpperCase();
    return PRESET_COMPARISONS.filter((item) => {
      if (region !== "all" && item.region !== region) return false;
      if (!clean) return true;
      return (
        item.from.includes(clean)
        || item.to.includes(clean)
        || `${item.from}/${item.to}`.includes(clean)
        || `${item.from} ${item.to}`.includes(clean)
        || item.previewProviders.some((p) => p.name.toUpperCase().includes(clean))
      );
    });
  }, [region, query]);

  useEffect(() => {
    if (!expandedId) return;
    const preset = PRESET_COMPARISONS.find((item) => item.id === expandedId);
    if (!preset) return;
    if (cacheRef.current[expandedId]?.status === "ready") return;

    const controller = new AbortController();
    setCache((prev) => (prev[expandedId]?.status === "ready" ? prev : { ...prev, [expandedId]: { status: "loading" } }));

    fetch(`/api/prices?${presetPricesQuery(preset).toString()}`, { signal: controller.signal, cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return (await res.json()) as PriceCheckResult;
      })
      .then((data) => {
        if (!controller.signal.aborted) {
          setCache((prev) => ({ ...prev, [expandedId]: { status: "ready", data } }));
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setCache((prev) => ({ ...prev, [expandedId]: { status: "error" } }));
        }
      });

    return () => controller.abort();
  }, [expandedId, retryNonce]);

  function togglePreset(preset: PresetComparison) {
    setExpandedId((current) => (current === preset.id ? null : preset.id));
  }

  return (
    <section className={styles.presetSection} aria-labelledby="preset-corridors-title">
      <div className={styles.presetHeader}>
        <div>
          <div className={styles.presetTitleWrap}>
            <h2 id="preset-corridors-title">Popular live comparisons</h2>
            <span className={styles.presetCountPill}>{PRESET_COMPARISONS.length} corridors</span>
          </div>
          <p>Click any corridor to compare live payouts, transfer fees, FX rate markup, speed and payment method side by side.</p>
        </div>
      </div>

      <div className={styles.presetToolbar}>
        <div className={styles.presetTabs} role="group" aria-label="Filter corridors by region">
          {REGION_TABS.map((tab) => (
            <button
              key={tab.value}
              type="button"
              className={styles.presetTab}
              aria-pressed={region === tab.value}
              onClick={() => setRegion(tab.value)}
            >
              {tab.label}
            </button>
          ))}
        </div>
        <label className={styles.presetSearchWrap}>
          <Search size={14} aria-hidden />
          <input
            type="search"
            className={styles.presetSearchInput}
            placeholder="Filter: INR, GBP, USD…"
            aria-label="Filter pre-built corridor comparisons"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>
      </div>

      <div className={styles.presetList} data-all={showAll || region !== "all" || query.trim() !== "" || undefined}>
        {visible.map((preset) => {
          const open = expandedId === preset.id;
          const entry = cache[preset.id];
          const readyData = entry?.status === "ready" ? entry.data : null;
          const liveTop = readyData ? pickTopComparisonRows(readyData.rows, 2) : [];
          const midRate = readyData?.reference?.rate ?? rates[`${preset.from}:${preset.to}`] ?? null;
          const rankedHeaders = liveTop.length >= 2
            ? liveTop.map((row) => ({ slug: row.providerSlug, name: row.providerName, logoUrl: row.logoUrl }))
            : preset.previewProviders.map((p) => ({ ...p, logoUrl: undefined }));

          return (
            <article key={preset.id} className={styles.presetCard} data-open={open}>
              <button
                type="button"
                className={styles.presetCardTrigger}
                aria-expanded={open}
                onClick={() => togglePreset(preset)}
              >
                <span className={styles.presetPair}>
                  <span className={styles.currencyBadge}>
                    <Flag code={preset.from.slice(0, 2)} size={16} round />
                    <span>{preset.from}</span>
                  </span>
                  <span className={styles.currencyBadge}>
                    <Flag code={preset.to.slice(0, 2)} size={16} round />
                    <span>{preset.to}</span>
                  </span>
                </span>

                <span className={styles.presetMetric}>
                  <span>Mid Market Rate</span>
                  <strong>{formatMidRate(preset.from, preset.to, midRate)}</strong>
                </span>

                <span className={styles.presetMetric}>
                  <span>Transfer Amount</span>
                  <strong>{formatCurrencyMoney(preset.amount, preset.from, { trimZeroCents: true })}</strong>
                </span>

                <span className={styles.presetRankers} aria-label="Top ranked providers">
                  {rankedHeaders.map((provider, idx) => (
                    <span key={provider.slug} className={styles.presetRankItem} data-rank={idx + 1}>
                      <span className={styles.presetRankNum}>{idx + 1}</span>
                      <ProviderLogo slug={provider.slug} name={provider.name} src={provider.logoUrl} size={34} />
                      <span className={styles.presetRankName}>{provider.name}</span>
                    </span>
                  ))}
                </span>

                <span className={styles.presetChevron} aria-hidden>
                  <ChevronDown size={18} />
                </span>
              </button>

              {open ? (
                <div className={styles.presetBody}>
                  {entry?.status === "loading" || !entry ? (
                    <div className={styles.presetLoading} role="status" aria-label={`Loading live prices for ${preset.from} to ${preset.to}`}>
                      <div className={styles.presetLoadingBar} style={{ width: "55%" }} />
                      <div className={styles.presetLoadingBar} style={{ width: "100%" }} />
                      <div className={styles.presetLoadingBar} style={{ width: "92%" }} />
                    </div>
                  ) : entry.status === "error" || !liveTop.length ? (
                    <div className={styles.presetError}>
                      <span>Live provider quotes for {preset.from} → {preset.to} are temporarily unavailable here.</span>
                      <div style={{ display: "inline-flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                        <button
                          type="button"
                          className={styles.presetInspectBtn}
                          onClick={() => setRetryNonce((n) => n + 1)}
                        >
                          <RotateCcw size={12} aria-hidden /> Try again
                        </button>
                        <Link
                          className={styles.presetBodyLink}
                          href={`/app/prices?from=${preset.from}&to=${preset.to}&amount=${preset.amount}`}
                        >
                          Open live calculator <ArrowUpRight size={13} aria-hidden />
                        </Link>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className={styles.facts}>
                        <div className={styles.factsTableWrap}>
                          <table>
                            <thead>
                              <tr>
                                <th scope="col" aria-label="Metric" />
                                {liveTop.map((row) => (
                                  <th scope="col" key={row.providerSlug} className={styles.factBrandHead}>
                                    <ProviderWordmark slug={row.providerSlug} name={row.providerName} src={row.logoUrl} size="regular" />
                                  </th>
                                ))}
                              </tr>
                            </thead>
                            <tbody>
                              <tr>
                                <th scope="row">Currency pair</th>
                                {liveTop.map((row) => (
                                  <td key={row.providerSlug} className={styles.factCell}>
                                    <strong>{preset.from} / {preset.to}</strong>
                                  </td>
                                ))}
                              </tr>
                              <tr>
                                <th scope="row">They get (after fees)</th>
                                {liveTop.map((row, idx) => (
                                  <td
                                    key={row.providerSlug}
                                    className={`${styles.factCell} ${idx === 0 && liveTop.length > 1 ? styles.factWinner : ""}`}
                                  >
                                    <strong>{formatCurrencyMoney(row.recipientAmount!, preset.to)}</strong>
                                  </td>
                                ))}
                              </tr>
                              <tr>
                                <th scope="row">Transfer fees</th>
                                {liveTop.map((row) => (
                                  <td key={row.providerSlug} className={styles.factCell}>
                                    <strong>{formatFeeAmountCell(row, preset.from)}</strong>
                                  </td>
                                ))}
                              </tr>
                              <tr>
                                <th scope="row">FX Rate</th>
                                {liveTop.map((row) => (
                                  <td key={row.providerSlug} className={styles.factCell}>
                                    <strong>{formatFxRate(row.rate)}</strong>
                                  </td>
                                ))}
                              </tr>
                              <tr>
                                <th scope="row">Markup</th>
                                {liveTop.map((row) => {
                                  const markup = computeRateMarkupPct(row.rate, midRate);
                                  return (
                                    <td key={row.providerSlug} className={styles.factCell}>
                                      <strong>{markup !== null ? `${markup.toFixed(2)}%` : "Unconfirmed"}</strong>
                                    </td>
                                  );
                                })}
                              </tr>
                              <tr>
                                <th scope="row">Delivery time</th>
                                {liveTop.map((row) => (
                                  <td key={row.providerSlug} className={styles.factCell} title={row.delivery ?? undefined}>
                                    <strong>{formatDeliveryCell(row.delivery)}</strong>
                                  </td>
                                ))}
                              </tr>
                              <tr>
                                <th scope="row">Cheapest payment method</th>
                                {liveTop.map((row) => (
                                  <td key={row.providerSlug} className={styles.factCell}>
                                    <strong>{paymentMethodLabel(row)}</strong>
                                  </td>
                                ))}
                              </tr>
                            </tbody>
                            <tfoot>
                              <tr className={styles.factCtaRow}>
                                <th scope="row" aria-label="Actions" />
                                {liveTop.map((row) => {
                                  const href = goHref(row.providerSlug, { from: preset.from, to: preset.to, amount: preset.amount }) ?? row.source.url;
                                  return (
                                    <td key={row.providerSlug}>
                                      {href ? (
                                        <a className={styles.visitBtn} href={href} target="_blank" rel="noreferrer noopener">
                                          Visit
                                        </a>
                                      ) : null}
                                    </td>
                                  );
                                })}
                              </tr>
                            </tfoot>
                          </table>
                        </div>
                      </div>

                      <div className={styles.presetBodyFoot}>
                        <Link
                          className={styles.presetBodyLink}
                          href={`/app/prices?from=${preset.from}&to=${preset.to}&amount=${preset.amount}`}
                        >
                          Compare all {readyData?.rows.length ?? "available"} providers for {preset.from} → {preset.to}
                          <ArrowUpRight size={13} aria-hidden />
                        </Link>
                        {onInspectMatchup && liveTop.length >= 2 ? (
                          <button
                            type="button"
                            className={styles.presetInspectBtn}
                            onClick={() => onInspectMatchup(
                              [liveTop[0]!.providerSlug, liveTop[1]!.providerSlug],
                              preset.fromCountry,
                              preset.toCountry,
                            )}
                          >
                            <Scale size={12} aria-hidden /> Compare KYC &amp; limits
                          </button>
                        ) : null}
                      </div>
                    </>
                  )}
                </div>
              ) : null}
            </article>
          );
        })}
      </div>
      {!showAll && region === "all" && query.trim() === "" && visible.length > 6 ? (
        <button type="button" className={styles.presetMore} onClick={() => setShowAll(true)}>
          Show all {visible.length} corridors
        </button>
      ) : null}
    </section>
  );
}
