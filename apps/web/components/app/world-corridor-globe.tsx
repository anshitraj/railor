"use client";

import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import Link from "next/link";
import { ArrowRight, ArrowUpRight, LocateFixed, Minus, Pause, Play, Plus } from "lucide-react";
import { Flag } from "@railor/ui";
import { COUNTRY_CENTROIDS } from "@railor/core/geo";
import type { GlobalRoute } from "@railor/core/route-map";
import { RailorLoadingScreen } from "../railor-loading-screen";
import { routeKey } from "./route-globe";
import type { EngineRoute, GlobeEngine } from "./world-globe-engine";
import styles from "./global-route-map.module.css";

const formatFee = (bps: number) => `${(bps / 100).toLocaleString("en-US", { maximumFractionDigits: 2 })}%`;
const LOADING_STEPS = ["Loading world borders", "Painting the planet", "Plotting payment corridors"] as const;

/**
 * The dark, rotatable 3D globe of payment corridors. three.js and the 50m world borders are loaded on demand
 * (see world-globe-engine.ts) so the rest of the page isn't weighed down by them.
 */
export function WorldCorridorGlobe({
  routes,
  selected,
  focus,
  countryName,
  onRoute,
  onCountry,
  onClearSelection,
}: {
  routes: GlobalRoute[];
  selected: GlobalRoute | null;
  focus: string | null;
  countryName: (code: string) => string;
  onRoute: (key: string) => void;
  onCountry: (code: string) => void;
  onClearSelection: () => void;
}) {
  const stageRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<GlobeEngine | null>(null);
  const labelRefs = useRef(new Map<string, HTMLElement>());
  const callbacks = useRef({ onRoute, onCountry });
  const reducedRef = useRef(false);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [hover, setHover] = useState<{ code: string; x: number; y: number } | null>(null);
  const [limits, setLimits] = useState({ atMin: false, atMax: false });
  const [spinning, setSpinning] = useState(true);
  const [reduced, setReduced] = useState(false);

  useEffect(() => { callbacks.current = { onRoute, onCountry }; });

  const activeKey = selected ? routeKey(selected) : null;
  const originCode = selected?.entityCountry ?? null;
  const destinationCode = selected?.destinationCountry ?? null;

  const engineRoutes = useMemo<EngineRoute[]>(
    () => routes.flatMap((route) => (route.entityCountry === route.destinationCountry
      ? []
      : [{ key: routeKey(route), origin: route.entityCountry, destination: route.destinationCountry, priced: Boolean(route.cheapest) }])),
    [routes],
  );

  const corridorCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const route of routes) {
      counts.set(route.entityCountry, (counts.get(route.entityCountry) ?? 0) + 1);
      counts.set(route.destinationCountry, (counts.get(route.destinationCountry) ?? 0) + 1);
    }
    return counts;
  }, [routes]);

  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => { reducedRef.current = query.matches; setReduced(query.matches); engineRef.current?.setReducedMotion(query.matches); };
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    let cancelled = false;
    let created: GlobeEngine | null = null;
    setStatus("loading");
    void (async () => {
      try {
        const { GlobeEngine: Engine } = await import("./world-globe-engine");
        const engine = await Engine.create({
          container: stage,
          centroids: COUNTRY_CENTROIDS,
          reducedMotion: reducedRef.current,
          handlers: {
            onHoverCountry: setHover,
            onHoverRoute: () => undefined,
            onPickCountry: (code) => callbacks.current.onCountry(code),
            onPickRoute: (key) => callbacks.current.onRoute(key),
            onLimits: setLimits,
          },
        });
        if (cancelled) { engine.dispose(); return; }
        created = engine;
        engineRef.current = engine;
        setStatus("ready");
      } catch {
        if (!cancelled) setStatus("error");
      }
    })();
    return () => {
      cancelled = true;
      created?.dispose();
      engineRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (status !== "ready") return;
    engineRef.current?.setState({ routes: engineRoutes, activeKey, origin: originCode, destination: destinationCode, focus });
  }, [status, engineRoutes, activeKey, originCode, destinationCode, focus]);

  const labelCodes = useMemo(
    () => (selected ? [selected.entityCountry, selected.destinationCountry] : focus ? [focus] : []),
    [selected, focus],
  );
  useEffect(() => {
    if (status === "ready") engineRef.current?.setLabels(new Map(labelRefs.current));
  }, [status, labelCodes]);

  useEffect(() => { engineRef.current?.setAutoRotate(spinning); }, [spinning, status]);

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const engine = engineRef.current;
    if (!engine) return;
    const step = 18;
    const actions: Record<string, () => void> = {
      ArrowLeft: () => engine.rotateBy(-step, 0),
      ArrowRight: () => engine.rotateBy(step, 0),
      ArrowUp: () => engine.rotateBy(0, step * 0.7),
      ArrowDown: () => engine.rotateBy(0, -step * 0.7),
      "+": () => engine.zoomBy(1.45),
      "=": () => engine.zoomBy(1.45),
      "-": () => engine.zoomBy(0.69),
      Home: () => engine.resetView(),
    };
    const action = actions[event.key];
    if (!action) return;
    event.preventDefault();
    action();
  }

  const compareHref = selected && selected.sourceCurrency && selected.destinationCurrency
    ? `/app/prices?${new URLSearchParams({
        from: selected.sourceCurrency,
        to: selected.destinationCurrency,
        amount: "1000",
        ...(selected.destinationCountry ? { toCountry: selected.destinationCountry } : {}),
      })}`
    : "/app/prices";

  function reset() {
    onClearSelection();
    engineRef.current?.resetView();
  }

  return (
    <div
      ref={stageRef}
      className={styles.mapStage}
      tabIndex={0}
      role="group"
      aria-label="Interactive 3D globe of payment corridors. Drag to rotate, scroll to zoom, arrow keys to turn, plus and minus to zoom."
      onKeyDown={onKeyDown}
    >
      {labelCodes.map((code, index) => (
        <div
          key={code}
          ref={(element) => { if (element) labelRefs.current.set(code, element); else labelRefs.current.delete(code); }}
          className={styles.globeLabel}
          data-tone={selected && index === 1 ? "destination" : "origin"}
          style={{ opacity: 0 }}
        >
          <span className={styles.globeLabelPill}>
            <Flag code={code} size={14} round />
            {code} · {countryName(code)}
          </span>
        </div>
      ))}

      {status === "loading" ? (
        <div className={styles.globeLoading}>
          <RailorLoadingScreen variant="inline" compact tone="dark" title="Preparing the globe" steps={LOADING_STEPS} showOrbiters={false} />
        </div>
      ) : null}
      {status === "error" ? (
        <p className={styles.globeFallback}>The 3D globe needs WebGL, which this browser couldn’t start. Browse every corridor in the list on the right.</p>
      ) : null}

      {hover ? (
        <div
          className={styles.mapTooltip}
          style={{
            left: `${Math.min(Math.max(hover.x + 16, 12), (stageRef.current?.clientWidth ?? 600) - 200)}px`,
            top: `${Math.max(hover.y - 44, 10)}px`,
          }}
          aria-hidden="true"
        >
          <Flag code={hover.code} size={16} round />
          <div>
            <strong>{countryName(hover.code)}</strong>
            <span>{corridorCounts.get(hover.code) ?? 0} corridors · Click to focus</span>
          </div>
        </div>
      ) : null}

      {selected ? (
        <div className={styles.routeHud} role="region" aria-label="Selected corridor summary">
          <div className={styles.routeHudHead}>
            <span className={styles.flags}>
              <Flag code={selected.entityCountry} size={22} round />
              <Flag code={selected.destinationCountry} size={22} round />
            </span>
            <div className={styles.routeHudTitle}>
              <strong>
                {countryName(selected.entityCountry)} <ArrowRight size={13} aria-hidden /> {countryName(selected.destinationCountry)}
              </strong>
              <span>
                {selected.sourceCurrency && selected.destinationCurrency ? `${selected.sourceCurrency} → ${selected.destinationCurrency} · ` : ""}
                {selected.supported} {selected.supported === 1 ? "provider" : "providers"}
                {selected.cheapest
                  ? ` · From ${formatFee(selected.cheapest.feeBps)} (${selected.cheapest.provider.name})`
                  : selected.indicativeFee
                    ? ` · From ${formatFee(selected.indicativeFee.feeBps)} + FX`
                    : ""}
              </span>
            </div>
          </div>
          <div className={styles.routeHudActions}>
            <Link href={compareHref} className={styles.routeHudCta}>
              Compare live prices <ArrowUpRight size={13} aria-hidden />
            </Link>
            <button type="button" className={styles.routeHudReset} onClick={reset}>Reset view</button>
          </div>
        </div>
      ) : null}

      <div className={styles.zoomControls} role="group" aria-label="Globe controls">
        <button type="button" aria-label="Zoom in" disabled={status !== "ready" || limits.atMin} onClick={() => engineRef.current?.zoomBy(1.45)}><Plus size={15} /></button>
        <button type="button" aria-label="Zoom out" disabled={status !== "ready" || limits.atMax} onClick={() => engineRef.current?.zoomBy(0.69)}><Minus size={15} /></button>
        <button type="button" aria-label="Reset globe view" title="Reset view" disabled={status !== "ready"} onClick={reset}><LocateFixed size={15} /></button>
        {!reduced ? (
          <button type="button" aria-label={spinning ? "Pause auto-rotation" : "Resume auto-rotation"} title={spinning ? "Pause rotation" : "Resume rotation"} aria-pressed={spinning} disabled={status !== "ready"} onClick={() => setSpinning((value) => !value)}>
            {spinning ? <Pause size={14} /> : <Play size={14} />}
          </button>
        ) : null}
      </div>
    </div>
  );
}
