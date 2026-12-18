"use client";

import { useMemo, useOptimistic, useState, useTransition, type CSSProperties } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowDownWideNarrow, ArrowRight, ArrowUpRight, ChevronDown, Compass, Search, X } from "lucide-react";
import { Flag } from "@railor/ui";
import { COUNTRY_CENTROIDS } from "@railor/core/geo";
import type { GlobalRoute } from "@railor/core/route-map";
import { decodeMapRoutes } from "../../lib/map-routes";
import { PROVIDER_HUBS } from "../../lib/provider-hubs";
import { ProviderLogo } from "./provider-logo";
import { routeKey } from "./route-globe";
import { WorldCorridorGlobe } from "./world-corridor-globe";
import styles from "./global-route-map.module.css";

export interface GlobalRouteMapProps {
  routes: string;
  countries: Array<{ code: string; name: string }>;
  preset: string;
  presets: Array<{ value: string; label: string }>;
  providersChecked: number;
  cheapestOverall: GlobalRoute | null;
}

const PAGE_SIZE = 14;
const cities = new Map<string, string>();
for (const hub of PROVIDER_HUBS) cities.set(hub.country, (cities.get(hub.country) ?? "") + " " + hub.city);
/** Phones show a short first page and let the page itself scroll, instead of a list that traps the finger. */
const PHONE_FIRST_PAGE = 6;
const fee = (bps: number) => (bps / 100).toLocaleString("en-US", { maximumFractionDigits: 2 }) + "%";

export function matchesRouteSearch(query: string, origin: string, destination: string) {
  const [from, to] = query.trim().toLowerCase().split(/\s*(?:→|->)\s*|\s+to\s+/, 2);
  const includes = (text: string, terms: string) => terms.split(/\s+/).every((term) => text.includes(term));
  const source = origin.toLowerCase();
  const target = destination.toLowerCase();
  return to === undefined ? includes(source + " " + target, from ?? "") : includes(source, from ?? "") && includes(target, to);
}

function featuredRoutes(routes: GlobalRoute[], limit: number): GlobalRoute[] {
  const remaining = routes.filter((route) => route.entityCountry !== route.destinationCountry);
  const featured: GlobalRoute[] = [];
  const places = new Set<string>();

  while (featured.length < limit && remaining.length) {
    let bestIndex = 0;
    let bestScore = -1;
    for (const [index, route] of remaining.entries()) {
      const score =
        Number(!places.has(route.entityCountry)) +
        Number(!places.has(route.destinationCountry)) +
        (route.cheapest ? 0.35 : 0);
      if (score > bestScore) {
        bestIndex = index;
        bestScore = score;
      }
    }
    const [route] = remaining.splice(bestIndex, 1);
    if (!route) break;
    featured.push(route);
    places.add(route.entityCountry);
    places.add(route.destinationCountry);
  }
  return featured;
}

export function GlobalRouteMap({ routes: payload, countries, preset, presets, providersChecked, cheapestOverall }: GlobalRouteMapProps) {
  const routes = useMemo(() => decodeMapRoutes(payload), [payload]);
  const router = useRouter();
  const [pending, transition] = useTransition();
  const [sortValue, setSortValue] = useOptimistic(preset);
  const [focus, setFocus] = useState<string | null>(null);
  const [pricedOnly, setPricedOnly] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const [selection, setSelection] = useState<string | null>(() => {
    const featured = routes.find(route => route.entityCountry === "GB" && route.destinationCountry === "IN");
    return featured ? routeKey(featured) : null;
  });
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(PAGE_SIZE);
  const labels = useMemo(() => new Map(countries.map((country) => [country.code, country.name])), [countries]);
  const name = (code: string) => labels.get(code) ?? code;

  // Never surface domestic self-loops on the cross-border atlas.
  const crossBorderRoutes = useMemo(
    () => routes.filter((route) => route.entityCountry !== route.destinationCountry),
    [routes],
  );

  const visible = useMemo(
    () =>
      crossBorderRoutes.filter(
        (route) =>
          (!pricedOnly || Boolean(route.cheapest || route.indicativeFee)) &&
          (!focus || route.entityCountry === focus || route.destinationCountry === focus),
      ),
    [crossBorderRoutes, focus, pricedOnly],
  );

  const searchResults = useMemo(() => {
    const results = !query.trim() ? visible.slice() : visible.filter((route) =>
      matchesRouteSearch(
        query,
        `${route.entityCountry} ${route.sourceCurrency ?? ""} ${labels.get(route.entityCountry) ?? ""}${cities.get(route.entityCountry) ?? ""}`,
        `${route.destinationCountry} ${route.destinationCurrency ?? ""} ${labels.get(route.destinationCountry) ?? ""}${cities.get(route.destinationCountry) ?? ""}`,
      ) || route.providers.some(provider => provider.name.toLowerCase().includes(query.trim().toLowerCase())),
    );
    return results.sort((a, b) => {
      if (preset === "cheapest") {
        // Complete published fees always rank ahead of partial indicative fees.
        const aComplete = a.cheapest?.feeBps ?? Infinity;
        const bComplete = b.cheapest?.feeBps ?? Infinity;
        if (aComplete !== bComplete) return aComplete - bComplete;
        const aInd = a.indicativeFee?.feeBps ?? Infinity;
        const bInd = b.indicativeFee?.feeBps ?? Infinity;
        if (aInd !== bInd) return aInd - bInd;
      }
      if (preset !== "balanced") {
        const scoreOrder = (b.rankScore ?? -Infinity) - (a.rankScore ?? -Infinity);
        if (scoreOrder) return scoreOrder;
      }
      return b.supported - a.supported || Number(Boolean(b.cheapest)) - Number(Boolean(a.cheapest)) || b.conditional - a.conditional;
    });
  }, [visible, query, labels, preset]);

  const selected = searchResults.find((route) => routeKey(route) === selection) ?? null;

  const mapped = useMemo(() => {
    const drawable = searchResults.filter((route) => COUNTRY_CENTROIDS[route.entityCountry] && COUNTRY_CENTROIDS[route.destinationCountry]);
    if (showAll) return drawable;
    const overview = featuredRoutes(drawable, focus ? 26 : 22);
    if (selected && !overview.includes(selected) && COUNTRY_CENTROIDS[selected.entityCountry] && COUNTRY_CENTROIDS[selected.destinationCountry]) {
      return [...overview, selected];
    }
    if (!overview.length) return drawable.slice(0, 22);
    return overview;
  }, [searchResults, showAll, focus, selected]);

  const lowestFee = searchResults.reduce<GlobalRoute | null>(
    (best, route) => (route.cheapest && (!best?.cheapest || route.cheapest.feeBps < best.cheapest.feeBps) ? route : best),
    null,
  );
  const highlight = lowestFee ?? (!query.trim() && !focus && !pricedOnly ? cheapestOverall : null);

  function toggleFocus(code: string) {
    setFocus((value) => (value === code ? null : code));
    setSelection(null);
    setLimit(PAGE_SIZE);
  }

  function selectRoute(key: string) {
    setSelection((current) => (current === key ? null : key));
    // Under a full-height list the details land off screen, so bring them up on phones.
    if (window.matchMedia("(max-width: 640px)").matches) {
      window.setTimeout(() => document.querySelector('[aria-label="Selected route"]')?.scrollIntoView({ block: "nearest", behavior: "smooth" }), 80);
    }
  }

  function clearAll() {
    setSelection(null);
    setFocus(null);
  }

  const selectedCompareHref =
    selected && selected.sourceCurrency && selected.destinationCurrency
      ? `/app/prices?${new URLSearchParams({
          from: selected.sourceCurrency,
          to: selected.destinationCurrency,
          amount: "1000",
          country: selected.entityCountry,
          destinationCountry: selected.destinationCountry,
          direction: "send",
        })}`
      : "/app/prices";

  return (
    <section className={styles.page} aria-labelledby="route-map-title">
      <header className={styles.heading}>
        <div>
          <span className={styles.eyebrow}>
            <i aria-hidden /> Cross-Border Payment Atlas
          </span>
          <h1 id="route-map-title">Global route map</h1>
          <p>Select a route to see providers, fees and eligibility.</p>
        </div>
        <dl className={styles.totals}>
          <div>
            <dt>Cross-border corridors</dt>
            <dd>{crossBorderRoutes.length.toLocaleString("en-US")}</dd>
          </div>
          <div>
            <dt>Countries</dt>
            <dd>{countries.length.toLocaleString("en-US")}</dd>
          </div>
          <div>
            <dt>Providers indexed</dt>
            <dd>{providersChecked.toLocaleString("en-US")}</dd>
          </div>
        </dl>
      </header>

      <div className={styles.controls}>
        <label className={styles.sort}>
          <ArrowDownWideNarrow size={15} aria-hidden />
          <span>Sort by</span>
          <span className={styles.select}>
            <select
              value={sortValue}
              disabled={pending}
              onChange={(event) => {
                const nextPreset = event.target.value;
                transition(() => {
                  setSortValue(nextPreset);
                  router.replace("/app/map?" + new URLSearchParams({ preset: nextPreset }), { scroll: false });
                });
              }}
            >
              {presets.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
            <ChevronDown size={14} aria-hidden />
          </span>
        </label>
        <label className={styles.feeFilter}>
          <input
            type="checkbox"
            checked={pricedOnly}
            onChange={(event) => {
              setPricedOnly(event.target.checked);
              setSelection(null);
              setLimit(PAGE_SIZE);
            }}
          />
          <span>Published fees only</span>
        </label>
        {focus ? (
          <button type="button" className={styles.filter} onClick={() => toggleFocus(focus)}>
            <Flag code={focus} size={16} round /> {name(focus)} <X size={13} aria-label="Remove country filter" />
          </button>
        ) : null}
        {selected ? (
          <button type="button" className={styles.filter} onClick={() => setSelection(null)}>
            <Flag code={selected.entityCountry} size={15} round />
            <span>
              {selected.entityCountry} → {selected.destinationCountry}
            </span>
            <X size={13} aria-label="Clear selected route" />
          </button>
        ) : null}
      </div>

      <div className={styles.workspace} aria-busy={pending}>
        <div className={styles.visual}>
          <div className={styles.visualHeader}>
            <div>
              <h2>
                <Compass size={16} aria-hidden />
                {selected
                  ? `${name(selected.entityCountry)} → ${name(selected.destinationCountry)}`
                  : focus
                    ? `${name(focus)} corridors`
                    : "Provider map"}
              </h2>
              <p>
                {selected
                  ? `${selected.supported} verified ${selected.supported === 1 ? "provider" : "providers"} · zoomed to route`
                  : `${mapped.length.toLocaleString("en-US")} of ${searchResults.length.toLocaleString("en-US")} corridors shown · click any route or country to zoom in`}
              </p>
            </div>
            <div className={styles.headerActions}>
              {selected || focus ? (
                <button className={styles.mapButton} type="button" onClick={clearAll}>
                  World view
                </button>
              ) : null}
              <button
                className={styles.mapButton}
                type="button"
                aria-pressed={showAll}
                onClick={() => setShowAll((value) => !value)}
              >
                {showAll ? "Show overview" : "Show all routes"}
              </button>
            </div>
          </div>

          <WorldCorridorGlobe
            routes={mapped}
            selected={selected}
            focus={focus}
            countryName={name}
            onRoute={selectRoute}
            onCountry={toggleFocus}
            onClearSelection={clearAll}
          />

          <div className={styles.legend}>
            <span>
              <i className={styles.legendPriced} /> Complete published fee
            </span>
            <span>
              <i className={styles.legendMapped} /> Documented coverage
            </span>
            <span>
              <i className={styles.legendOrigin} /> Origin
            </span>
            <span>
              <i className={styles.legendDest} /> Destination
            </span>
            <span className={styles.dragHint}>Drag to rotate · Scroll to zoom</span>
          </div>
        </div>

        <aside className={styles.sidebar} aria-label="Route explorer">
          <div className={styles.finder}>
            <h2>Find a route</h2>
            <div className={styles.search}>
              <Search size={15} aria-hidden />
              <input
                aria-label="Search by city, country, currency or provider"
                placeholder="City, currency or provider"
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value);
                  setSelection(null);
                  setLimit(PAGE_SIZE);
                }}
              />
              {query ? (
                <button
                  type="button"
                  aria-label="Clear route search"
                  onClick={() => {
                    setQuery("");
                    setLimit(PAGE_SIZE);
                  }}
                >
                  <X size={15} />
                </button>
              ) : null}
            </div>
            <p className={styles.resultCount} role="status">
              {searchResults.length.toLocaleString("en-US")} {searchResults.length === 1 ? "corridor" : "corridors"}
            </p>
          </div>

          <div data-lenis-prevent className={styles.results} data-first={limit === PAGE_SIZE || undefined} tabIndex={searchResults.length > 4 ? 0 : undefined} aria-label="Matching routes">
            {searchResults.length ? (
              <>
                <ul>
                  {searchResults.slice(0, limit).map((route) => {
                    const key = routeKey(route);
                    const active = selected && routeKey(selected) === key;
                    return (
                      <li key={key}>
                        <button
                          className={styles.route}
                          type="button"
                          aria-pressed={Boolean(active)}
                          onClick={() => selectRoute(key)}
                        >
                          <span className={styles.flags}>
                            <Flag code={route.entityCountry} size={22} round />
                            <Flag code={route.destinationCountry} size={22} round />
                          </span>
                          <span className={styles.routeText}>
                            <strong>
                              {name(route.entityCountry)} <ArrowRight size={12} aria-hidden /> {name(route.destinationCountry)}
                            </strong>
                            <small>
                              {route.supported
                                ? `${route.supported} ${route.supported === 1 ? "provider" : "providers"}`
                                : "Eligibility checks required"}
                              {route.sourceCurrency && route.destinationCurrency
                                ? ` · ${route.sourceCurrency}→${route.destinationCurrency}`
                                : ""}
                            </small>
                          </span>
                          {route.cheapest ? (
                            <span className={styles.routeFee} title={`Complete published fee via ${route.cheapest.provider.name}`}>
                              {fee(route.cheapest.feeBps)}
                            </span>
                          ) : route.indicativeFee ? (
                            <span
                              className={styles.routeFeePartial}
                              title={`Published upfront fee via ${route.indicativeFee.provider.name}; FX spread quoted separately`}
                            >
                              {fee(route.indicativeFee.feeBps)} + FX
                            </span>
                          ) : (
                            <span className={styles.routeArrow}>
                              <ArrowRight size={14} aria-hidden />
                            </span>
                          )}
                        </button>
                      </li>
                    );
                  })}
                </ul>
                {searchResults.length > limit || (limit === PAGE_SIZE && searchResults.length > PHONE_FIRST_PAGE) ? (
                  <button type="button" className={searchResults.length > limit ? styles.more : `${styles.more} ${styles.morePhone}`} onClick={() => setLimit((value) => value + PAGE_SIZE)}>
                    Show more routes <ChevronDown size={14} />
                  </button>
                ) : null}
              </>
            ) : (
              <p className={styles.empty}>No corridors match your filters.</p>
            )}
          </div>

          {selected ? (
            <section aria-label="Selected route" className={styles.details} key={routeKey(selected) + preset}>
              <span className={styles.selectedKicker}>Selected route</span>
              <div className={styles.selectedHeading}>
                <div className={styles.selectedTitleWrap}>
                  <span className={styles.flags}>
                    <Flag code={selected.entityCountry} size={20} round />
                    <Flag code={selected.destinationCountry} size={20} round />
                  </span>
                  <h2>
                    {name(selected.entityCountry)} <ArrowRight size={14} aria-hidden /> {name(selected.destinationCountry)}
                  </h2>
                </div>
                <button type="button" aria-label="Clear selected route" onClick={() => setSelection(null)}>
                  <X size={16} />
                </button>
              </div>
              <p className={styles.routeStats}>
                {selected.supported} verified {selected.supported === 1 ? "provider" : "providers"}
                {selected.sourceCurrency && selected.destinationCurrency
                  ? ` · ${selected.sourceCurrency} → ${selected.destinationCurrency}`
                  : ""}
                {selected.conditional ? ` · ${selected.conditional} need extra checks` : ""}
              </p>
              <ul data-lenis-prevent className={styles.providers} aria-label="Ranked providers" tabIndex={selected.providers.length > 3 ? 0 : undefined}>
                {selected.providers.map((provider, index) => (
                  <li
                    className={styles.provider}
                    key={provider.slug}
                    style={{ "--enter-delay": Math.min(index, 5) * 40 + "ms" } as CSSProperties}
                  >
                    <ProviderLogo slug={provider.slug} name={provider.name} size={28} loading="eager" />
                    <span>
                      <strong>{provider.name}</strong>
                      <small>{provider.status === "supported" ? "Verified corridor" : "Additional checks"}</small>
                    </span>
                    {provider.feeBps !== null ? (
                      <span className={styles.providerFee}>
                        {fee(provider.feeBps)}
                        <small>Published fee</small>
                      </span>
                    ) : provider.indicativeFeeBps != null ? (
                      <span className={styles.providerFeePartial}>
                        {fee(provider.indicativeFeeBps)} + FX
                        <small>Upfront fee</small>
                      </span>
                    ) : null}
                  </li>
                ))}
              </ul>
              <div className={styles.detailActions}>
                <Link href={selectedCompareHref} className={styles.detailLink}>
                  Compare this route <ArrowUpRight size={15} aria-hidden />
                </Link>
                <Link
                  href={
                    "/app/corridors?" +
                    new URLSearchParams({
                      route: JSON.stringify({
                        entityCountry: selected.entityCountry,
                        destinationCountry: selected.destinationCountry,
                        customerType: "business",
                      }),
                      preset,
                    })
                  }
                  className={styles.detailLinkSecondary}
                >
                  Eligibility &amp; terms <ArrowUpRight size={14} aria-hidden />
                </Link>
              </div>
            </section>
          ) : (
            <div className={styles.details}>
              {highlight?.cheapest ? (
                <button type="button" className={styles.highlight} onClick={() => selectRoute(routeKey(highlight))}>
                  <span className={styles.highlightLeft}>
                    <span className={styles.flags}>
                      <Flag code={highlight.entityCountry} size={20} round />
                      <Flag code={highlight.destinationCountry} size={20} round />
                    </span>
                    <span>
                      <small>Lowest complete published fee · {highlight.cheapest.provider.name}</small>
                      <strong>
                        {name(highlight.entityCountry)} → {name(highlight.destinationCountry)}
                      </strong>
                    </span>
                  </span>
                  <span className={styles.highlightFee}>
                    {fee(highlight.cheapest.feeBps)} <ArrowUpRight size={14} aria-hidden />
                  </span>
                </button>
              ) : (
                <p className={styles.empty}>Click any route or country on the map to zoom in and see verified providers.</p>
              )}
            </div>
          )}
        </aside>
      </div>
    </section>
  );
}
