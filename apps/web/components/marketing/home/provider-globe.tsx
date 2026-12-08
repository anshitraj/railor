"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, LocateFixed, Minus, Pause, Play, Plus, X } from "lucide-react";
import { Flag } from "@railor/ui";
import { COUNTRY_CENTROIDS } from "@railor/core/geo";
import { PROVIDER_HUBS, type ProviderHub } from "../../../lib/provider-hubs";
import { ProviderLogo } from "../../app/provider-logo";
import type { EngineRoute, GlobeEngine } from "../../app/world-globe-engine";
import styles from "./provider-globe.module.css";

/** Opens over the Gulf and India, with Europe and South-East Asia in view. */
const HOME_VIEW = { target: { lat: 22, lng: 64 }, distance: 3.2 };
const CORRIDORS: EngineRoute[] = [
  ["US", "IN"], ["GB", "IN"], ["AE", "IN"], ["DE", "IN"], ["CA", "IN"],
  ["SG", "IN"], ["AU", "IN"], ["US", "PH"], ["US", "MX"], ["GB", "NG"],
].map(([origin, destination]) => ({ key: `${origin}-${destination}`, origin: origin!, destination: destination!, priced: true }));

const LOGOS_PER_PIN = 3;
/** Bengaluru, then the busiest cities, so these keep their logos when pins crowd each other. */
const rank = (hub: ProviderHub) => (hub.city === "Bengaluru" ? Infinity : hub.providers.length);
const HUBS = [...PROVIDER_HUBS].sort((a, b) => rank(b) - rank(a));

const countryNames = new Intl.DisplayNames(["en"], { type: "region" });
const companies = (count: number) => `${count} ${count === 1 ? "company" : "companies"}`;

/** Size of a pin with its logos showing; the engine uses it to stop pins overlapping. */
function pinSize(hub: ProviderHub) {
  const shown = Math.min(hub.providers.length, LOGOS_PER_PIN);
  const logos = 28 + (shown - 1) * 20 + (hub.providers.length > shown ? 28 : 0) + 8;
  return { width: Math.max(logos, hub.city.length * 6.5 + 12), height: 52 };
}

export function ProviderGlobe() {
  const stageRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<GlobeEngine | null>(null);
  const pinRefs = useRef(new Map<string, HTMLElement>());
  const reducedRef = useRef(false);
  const [near, setNear] = useState(false);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [selected, setSelected] = useState<ProviderHub | null>(null);
  const [spinning, setSpinning] = useState(true);
  const [reduced, setReduced] = useState(false);
  const [limits, setLimits] = useState({ atMin: false, atMax: false });

  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => {
      reducedRef.current = query.matches;
      setReduced(query.matches);
      engineRef.current?.setReducedMotion(query.matches);
    };
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);

  // three.js and the world borders are only fetched once the visitor is close to this section.
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage || near) return;
    const observer = new IntersectionObserver(
      ([entry]) => { if (entry?.isIntersecting) setNear(true); },
      { rootMargin: "700px 0px" },
    );
    observer.observe(stage);
    return () => observer.disconnect();
  }, [near]);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage || !near) return;
    let cancelled = false;
    let created: GlobeEngine | null = null;
    void (async () => {
      try {
        const { GlobeEngine: Engine } = await import("../../app/world-globe-engine");
        const engine = await Engine.create({
          container: stage,
          centroids: COUNTRY_CENTROIDS,
          reducedMotion: reducedRef.current,
          home: HOME_VIEW,
          embedded: true,
          handlers: {
            onHoverCountry: () => undefined,
            onHoverRoute: () => undefined,
            onPickCountry: () => undefined,
            onPickRoute: () => undefined,
            onLimits: setLimits,
          },
        });
        if (cancelled) { engine.dispose(); return; }
        created = engine;
        engineRef.current = engine;
        engine.setState({ routes: CORRIDORS, activeKey: null, origin: null, destination: null, focus: null });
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
  }, [near]);

  useEffect(() => {
    if (status !== "ready") return;
    const ordered = selected ? [selected, ...HUBS.filter((hub) => hub !== selected)] : HUBS;
    engineRef.current?.setPins(ordered.flatMap((hub) => {
      const element = pinRefs.current.get(hub.city);
      return element ? [{ element, lat: hub.lat, lng: hub.lng, ...pinSize(hub) }] : [];
    }));
  }, [status, selected]);

  useEffect(() => {
    engineRef.current?.setAutoRotate(spinning && !selected);
  }, [spinning, selected, status]);

  function open(hub: ProviderHub) {
    setSelected(hub);
    engineRef.current?.flyTo({ target: { lat: hub.lat, lng: hub.lng }, distance: 2.2 });
  }

  function reset() {
    setSelected(null);
    engineRef.current?.resetView();
  }

  const ready = status === "ready";

  return (
    <div className={styles.shell}>
      <div
        ref={stageRef}
        className={styles.stage}
        role="group"
        aria-label="Interactive globe of payment companies by head-office city. Drag to turn it, then pick a city."
      >
        {HUBS.map((hub) => (
          <div
            key={hub.city}
            ref={(element) => { if (element) pinRefs.current.set(hub.city, element); else pinRefs.current.delete(hub.city); }}
            className={styles.pin}
            data-active={selected === hub}
            // Starts as a dot so no logo is fetched until the globe has placed the pin; the engine owns it after that.
            data-compact="true"
          >
            <button type="button" onClick={() => open(hub)} aria-label={`${hub.city}: ${companies(hub.providers.length)}`} title={hub.city}>
              <span className={styles.dot} aria-hidden />
              <span className={styles.full}>
                <span className={styles.logos}>
                  {hub.providers.slice(0, LOGOS_PER_PIN).map(([slug, name]) => (
                    <ProviderLogo key={slug} slug={slug} name={name} size={28} className={styles.logo} />
                  ))}
                  {hub.providers.length > LOGOS_PER_PIN ? <span className={styles.more}>+{hub.providers.length - LOGOS_PER_PIN}</span> : null}
                </span>
                <span className={styles.city}>{hub.city}</span>
              </span>
            </button>
          </div>
        ))}

        {status === "loading" ? <p className={styles.note} role="status">Loading the globe…</p> : null}
        {status === "error" ? (
          <p className={styles.note}>
            The globe needs WebGL, which this browser couldn’t start. <Link href="/providers">See every provider</Link>
          </p>
        ) : null}

        <div className={styles.controls} role="group" aria-label="Globe controls">
          <button type="button" aria-label="Zoom in" disabled={!ready || limits.atMin} onClick={() => engineRef.current?.zoomBy(1.45)}><Plus size={16} /></button>
          <button type="button" aria-label="Zoom out" disabled={!ready || limits.atMax} onClick={() => engineRef.current?.zoomBy(0.69)}><Minus size={16} /></button>
          <button type="button" aria-label="Reset globe view" disabled={!ready} onClick={reset}><LocateFixed size={16} /></button>
          {!reduced ? (
            <button type="button" aria-label={spinning ? "Pause rotation" : "Resume rotation"} disabled={!ready} onClick={() => setSpinning((value) => !value)}>
              {spinning ? <Pause size={15} /> : <Play size={15} />}
            </button>
          ) : null}
        </div>
      </div>

      {selected ? (
        <aside className={styles.card} aria-label={`Companies headquartered in ${selected.city}`}>
          <header>
            <Flag code={selected.country} size={28} round />
            <div>
              <strong>{selected.city}</strong>
              <span>{countryNames.of(selected.country)} · {companies(selected.providers.length)}</span>
            </div>
            <button type="button" aria-label="Close" onClick={reset}><X size={16} /></button>
          </header>
          {/* data-lenis-prevent: the smooth page scroll must not take the wheel from this list. */}
          <ul data-lenis-prevent>
            {selected.providers.map(([slug, name, profile]) => (
              <li key={slug}>
                {profile ? (
                  <Link href={`/providers/${slug}`}>
                    <ProviderLogo slug={slug} name={name} size={30} />
                    {name}
                    <ArrowUpRight size={14} aria-hidden />
                  </Link>
                ) : (
                  <span>
                    <ProviderLogo slug={slug} name={name} size={30} />
                    {name}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </aside>
      ) : null}
    </div>
  );
}
