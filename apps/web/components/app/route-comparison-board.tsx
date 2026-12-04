"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { ArrowLeftRight, ArrowRight, Building2, Globe2, LoaderCircle, Plus, Scale, Sparkles, UserRound, X } from "lucide-react";
import { Flag, type PickerOption } from "@railor/ui";
import { compareRoute } from "../../app/app/compare/actions";
import { popularMatchups, rankSecondProviders, suggestedPeersFor, type CompareProviderOption } from "../../lib/provider-peers";
import type { RouteComparison, RouteComparisonRequest } from "../../lib/route-comparison-model";
import { ProviderLogo } from "./provider-logo";
import { PresetCorridorComparisons } from "./preset-corridor-comparisons";
import { RouteOptionPicker } from "./route-option-picker";
import { RouteComparisonResults } from "./route-comparison-results";
import styles from "./route-comparison.module.css";

type Draft = {
  providers: [string, string];
  from: string;
  to: string;
  customerType: RouteComparisonRequest["customerType"];
  product?: RouteComparisonRequest["product"];
};

export function RouteComparisonBoard({
  providers,
  countries,
  initialProviders,
  initialCountry,
  initialRoute,
  initialRates = {},
}: {
  providers: CompareProviderOption[];
  countries: PickerOption[];
  initialProviders: [string, string];
  initialCountry: string;
  initialRoute?: { from: string; to: string };
  initialRates?: Record<string, number>;
}) {
  const [draft, setDraft] = useState<Draft>({
    providers: initialProviders,
    from: initialRoute?.from ?? "",
    to: initialRoute?.to ?? "",
    customerType: "business",
  });
  const [routeOpen, setRouteOpen] = useState(Boolean(initialRoute));
  const [comparison, setComparison] = useState<RouteComparison | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const result = useRef<HTMLDivElement>(null);
  const runIdRef = useRef(0);
  const lastRunKeyRef = useRef<string>("");

  const hasProviders = Boolean(draft.providers[0] && draft.providers[1] && draft.providers[0] !== draft.providers[1]);
  const partialRoute = Boolean(draft.from) !== Boolean(draft.to);
  const hasFullRoute = Boolean(draft.from && draft.to);
  const ready = hasProviders && !partialRoute;

  const firstProvider = useMemo(() => providers.find(option => option.value === draft.providers[0]), [providers, draft.providers]);
  const secondProvider = useMemo(() => providers.find(option => option.value === draft.providers[1]), [providers, draft.providers]);
  const secondOptions = useMemo(() => rankSecondProviders(draft.providers[0], providers), [providers, draft.providers]);
  const firstOptions = useMemo(() => providers.filter(item => item.value !== draft.providers[1]), [providers, draft.providers]);
  const peerChips = useMemo(
    () => (draft.providers[0] && !draft.providers[1] ? suggestedPeersFor(draft.providers[0], providers, 6) : []),
    [draft.providers, providers],
  );
  const quickMatchups = useMemo(
    () => (!draft.providers[0] && !draft.providers[1] ? popularMatchups(providers, 4) : []),
    [draft.providers, providers],
  );

  const runComparison = useCallback(async (next: Draft, scroll = false) => {
    const validProviders = Boolean(next.providers[0] && next.providers[1] && next.providers[0] !== next.providers[1]);
    const isPartialRoute = Boolean(next.from) !== Boolean(next.to);
    if (!validProviders || isPartialRoute) return;

    const payload: RouteComparisonRequest = {
      providers: next.providers,
      customerType: next.customerType,
      ...(next.from && next.to ? { from: next.from, to: next.to } : {}),
      ...(next.product ? { product: next.product } : {}),
    };
    const key = JSON.stringify(payload);
    lastRunKeyRef.current = key;

    const runId = ++runIdRef.current;
    setPending(true);
    setError("");
    try {
      const checked = await compareRoute(payload);
      if (runId !== runIdRef.current) return;
      if (checked.ok) {
        setComparison(checked.result);
        if (scroll) {
          requestAnimationFrame(() => {
            const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
            result.current?.scrollIntoView({ block: "start", behavior: reduced ? "instant" : "smooth" });
          });
        }
      } else {
        setComparison(null);
        setError(checked.error);
      }
    } catch {
      if (runId !== runIdRef.current) return;
      setComparison(null);
      setError("Could not complete the comparison. Try again.");
    } finally {
      if (runId === runIdRef.current) setPending(false);
    }
  }, []);

  // Auto-compare whenever two distinct providers are selected and route is either complete or cleared.
  useEffect(() => {
    if (!ready) return;
    const payload = {
      providers: draft.providers,
      customerType: draft.customerType,
      ...(draft.from && draft.to ? { from: draft.from, to: draft.to } : {}),
      ...(draft.product ? { product: draft.product } : {}),
    };
    const key = JSON.stringify(payload);
    if (key === lastRunKeyRef.current) return;
    void runComparison(draft, false);
  }, [draft, ready, runComparison]);

  function update(next: Partial<Draft>) {
    setDraft(value => {
      const merged = { ...value, ...next };
      const stillReady = Boolean(
        merged.providers[0] && merged.providers[1] && merged.providers[0] !== merged.providers[1]
        && (Boolean(merged.from) === Boolean(merged.to)),
      );
      if (!stillReady) {
        lastRunKeyRef.current = "";
        setComparison(null);
      }
      return merged;
    });
    setError("");
  }

  function chooseProvider(index: 0 | 1, slug: string) {
    const values = [...draft.providers] as [string, string];
    values[index] = slug;
    update({ providers: values });
  }

  function swapProviders() {
    if (!draft.providers[0] && !draft.providers[1]) return;
    update({ providers: [draft.providers[1], draft.providers[0]] });
  }

  function openRouteFilter() {
    setRouteOpen(true);
    if (!draft.from && initialCountry) {
      update({ from: initialCountry });
    }
  }

  function clearRouteFilter() {
    setRouteOpen(false);
    update({ from: "", to: "", product: undefined });
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!ready) return;
    lastRunKeyRef.current = "";
    await runComparison(draft, true);
  }

  const fromName = countries.find(c => c.value === draft.from)?.label;
  const toName = countries.find(c => c.value === draft.to)?.label;

  return (
    <section className={styles.page} aria-labelledby="compare-providers-title">
      <header className={styles.pageHeader}>
        <h1 id="compare-providers-title">Compare providers</h1>
        <p>Pick any two providers to compare fees, KYC documents, limits and speed side by side — then optionally narrow to a country corridor.</p>
      </header>

      <form className={styles.setup} onSubmit={submit} aria-busy={pending}>
        <fieldset disabled={pending}>
          {/* Provider-first hero header */}
          <div className={styles.matchupHead}>
            <div className={styles.matchupTitle}>
              <Scale size={17} aria-hidden />
              <h2>Head-to-head matchup</h2>
            </div>
            <div className={styles.accountToggle} role="group" aria-label="Account type">
              <button
                type="button"
                aria-pressed={draft.customerType === "business"}
                onClick={() => update({ customerType: "business" })}
              >
                <Building2 size={14} aria-hidden /> Business
              </button>
              <button
                type="button"
                aria-pressed={draft.customerType === "individual"}
                onClick={() => update({ customerType: "individual" })}
              >
                <UserRound size={14} aria-hidden /> Personal
              </button>
            </div>
          </div>

          {/* Side-by-side Provider 1 vs Provider 2 selectors */}
          <div className={styles.slots}>
            <div className={styles.slot} data-selected={Boolean(firstProvider)}>
              <span className={styles.slotMark}>
                {firstProvider ? <ProviderLogo slug={firstProvider.value} name={firstProvider.label} size={42} loading="eager" /> : <Building2 size={21} aria-hidden />}
              </span>
              <div className={styles.slotContent}>
                <h2>First provider</h2>
                <RouteOptionPicker
                  label="First provider"
                  options={firstOptions}
                  value={draft.providers[0]}
                  menuWidth={320}
                  showCode={false}
                  placeholder="Choose first provider"
                  onChange={value => chooseProvider(0, value)}
                  renderMark={value => <ProviderLogo slug={value} name={providers.find(item => item.value === value)?.label ?? value} size={22} />}
                />
                {firstProvider ? (
                  <p className={styles.slotMeta}>
                    <strong>{firstProvider.category}</strong>
                    {firstProvider.description ? ` · ${firstProvider.description}` : ""}
                  </p>
                ) : (
                  <p className={styles.slotHint}>Pick any provider — we’ll suggest its closest peers next.</p>
                )}
              </div>
            </div>

            <div className={styles.vsColumn}>
              <button
                type="button"
                className={styles.vsSwap}
                aria-label="Swap providers"
                title="Swap providers"
                disabled={!draft.providers[0] && !draft.providers[1]}
                onClick={swapProviders}
              >
                <span className={styles.vsLabel}>VS</span>
                <ArrowLeftRight size={14} aria-hidden className={styles.vsIcon} />
              </button>
            </div>

            <div className={styles.slot} data-selected={Boolean(secondProvider)}>
              <span className={styles.slotMark}>
                {secondProvider ? <ProviderLogo slug={secondProvider.value} name={secondProvider.label} size={42} loading="eager" /> : <Building2 size={21} aria-hidden />}
              </span>
              <div className={styles.slotContent}>
                <h2>Second provider</h2>
                <RouteOptionPicker
                  label="Second provider"
                  options={secondOptions}
                  value={draft.providers[1]}
                  menuWidth={320}
                  showCode={false}
                  placeholder={firstProvider ? `Compare ${firstProvider.label} against…` : "Choose second provider"}
                  onChange={value => chooseProvider(1, value)}
                  renderMark={value => <ProviderLogo slug={value} name={providers.find(item => item.value === value)?.label ?? value} size={22} />}
                />
                {secondProvider ? (
                  <p className={styles.slotMeta}>
                    <strong>{secondProvider.category}</strong>
                    {secondProvider.description ? ` · ${secondProvider.description}` : ""}
                  </p>
                ) : (
                  <p className={styles.slotHint}>
                    {firstProvider ? `Top peers for ${firstProvider.label} are listed first.` : "Select a second provider to compare instantly."}
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* Contextual smart suggestions: peer chips after Provider 1, or popular pairs when empty */}
          {peerChips.length ? (
            <div className={styles.suggestStrip} aria-label={`Suggested comparisons for ${firstProvider?.label}`}>
              <span className={styles.suggestLabel}><Sparkles size={13} aria-hidden /> Compare {firstProvider?.label} with:</span>
              <div className={styles.suggestChips}>
                {peerChips.map(peer => (
                  <button
                    key={peer.value}
                    type="button"
                    className={styles.peerChip}
                    onClick={() => chooseProvider(1, peer.value)}
                  >
                    <ProviderLogo slug={peer.value} name={peer.label} size={18} />
                    <span>{peer.label}</span>
                  </button>
                ))}
              </div>
            </div>
          ) : quickMatchups.length ? (
            <div className={styles.suggestStrip} aria-label="Popular comparisons">
              <span className={styles.suggestLabel}><Sparkles size={13} aria-hidden /> Popular matchups:</span>
              <div className={styles.suggestChips}>
                {quickMatchups.map(([a, b]) => (
                  <button
                    key={`${a.value}-${b.value}`}
                    type="button"
                    className={styles.pairChip}
                    onClick={() => update({ providers: [a.value, b.value] })}
                  >
                    <ProviderLogo slug={a.value} name={a.label} size={17} />
                    <span>{a.label}</span>
                    <em>vs</em>
                    <ProviderLogo slug={b.value} name={b.label} size={17} />
                    <span>{b.label}</span>
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          {/* Optional country corridor drawer */}
          {routeOpen ? (
            <div className={styles.routeSetup}>
              <div className={styles.routeHeader}>
                <h3><Globe2 size={15} aria-hidden /> Country corridor <span className={styles.optionalTag}>Optional</span></h3>
                <button type="button" className={styles.clearRoute} onClick={clearRouteFilter}>
                  <X size={13} aria-hidden /> Clear route
                </button>
              </div>
              <div className={styles.countries}>
                <div>
                  <span>From country</span>
                  <RouteOptionPicker
                    label="From country"
                    options={countries}
                    value={draft.from}
                    menuWidth={280}
                    placeholder="Choose country"
                    onChange={from => update({ from })}
                    renderMark={code => <Flag code={code} size={19} round />}
                  />
                </div>
                <button type="button" className={styles.swap} aria-label="Swap countries" onClick={() => update({ from: draft.to, to: draft.from })}>
                  <ArrowLeftRight size={17} />
                </button>
                <div>
                  <span>To country</span>
                  <RouteOptionPicker
                    label="To country"
                    options={countries}
                    value={draft.to}
                    menuWidth={280}
                    placeholder="Choose country"
                    onChange={to => update({ to })}
                    renderMark={code => <Flag code={code} size={19} round />}
                  />
                </div>
              </div>
              <div className={styles.routeFoot}>
                <label className={styles.profile}>
                  <span>Payment type</span>
                  <select value={draft.product ?? ""} onChange={event => update({ product: (event.target.value || undefined) as Draft["product"] })}>
                    <option value="">Any transfer product</option>
                    <option value="payout">Payout</option>
                    <option value="collection">Collection</option>
                    <option value="off_ramp">Stablecoin cash-out</option>
                  </select>
                </label>
                {partialRoute ? (
                  <p className={styles.routeWarn}>Pick both countries to check route eligibility, or clear the route to compare globally.</p>
                ) : draft.customerType === "business" ? (
                  <p>From is your registration and funding country.</p>
                ) : null}
              </div>
            </div>
          ) : (
            <div className={styles.routeCollapsed}>
              <div className={styles.routeCollapsedInfo}>
                <Globe2 size={16} aria-hidden />
                <div>
                  <strong>Filter by country route <span className={styles.optionalTagLight}>Optional</span></strong>
                  <p>Check exact From → To eligibility, local payout rails, transfer taxes and country-specific KYC.</p>
                </div>
              </div>
              <button type="button" className={styles.addRouteBtn} onClick={openRouteFilter}>
                <Plus size={14} aria-hidden /> Add route
              </button>
            </div>
          )}
        </fieldset>

        <div className={styles.runRow}>
          <p>
            {pending
              ? `Comparing ${firstProvider?.label ?? "providers"}${secondProvider ? ` vs ${secondProvider.label}` : ""}…`
              : partialRoute
                ? "Choose both From and To countries to apply route filtering, or click Clear route."
                : ready && hasFullRoute
                  ? `Showing ${firstProvider?.label} vs ${secondProvider?.label} for ${fromName} → ${toName}.`
                  : ready
                    ? `Showing ${firstProvider?.label} vs ${secondProvider?.label} (${draft.customerType === "business" ? "Business" : "Personal"} overview).`
                    : firstProvider
                      ? `Pick a second provider to compare against ${firstProvider.label}.`
                      : "Pick two providers above to compare fees, KYC documents, limits and speed."}
          </p>
          <button className={styles.run} type="submit" disabled={!ready || pending} data-loading={pending}>
            {pending ? <LoaderCircle size={17} aria-hidden /> : <Scale size={17} aria-hidden />}
            {pending ? "Comparing…" : comparison ? "Refresh comparison" : "Compare providers"}
            {!pending ? <ArrowRight size={16} aria-hidden /> : null}
          </button>
        </div>
      </form>

      {pending && !comparison ? (
        <div className={styles.progress} role="status">
          <span className={styles.progressTrack} aria-hidden />
          <span>
            <strong>{hasFullRoute ? "Checking your route" : "Comparing providers"}</strong>
            <small>Pulling verified fees, limits, KYC requirements and official sources.</small>
          </span>
        </div>
      ) : null}
      {error ? <p className={styles.error} role="alert">{error}</p> : null}
      {comparison ? (
        <div ref={result} tabIndex={-1} className={styles.resultsAnchor}>
          <RouteComparisonResults comparison={comparison} shareable />
        </div>
      ) : null}

      <PresetCorridorComparisons
        initialRates={initialRates}
        onInspectMatchup={([firstSlug, secondSlug], fromCountry, toCountry) => {
          const validFirst = providers.some(p => p.value === firstSlug);
          const validSecond = providers.some(p => p.value === secondSlug);
          if (!validFirst || !validSecond) return;
          const validFrom = countries.some(c => c.value === fromCountry) ? fromCountry : "";
          const validTo = countries.some(c => c.value === toCountry) ? toCountry : "";
          setRouteOpen(Boolean(validFrom && validTo));
          update({
            providers: [firstSlug, secondSlug],
            customerType: "individual",
            ...(validFrom && validTo ? { from: validFrom, to: validTo } : { from: "", to: "" }),
          });
        }}
      />
    </section>
  );
}
