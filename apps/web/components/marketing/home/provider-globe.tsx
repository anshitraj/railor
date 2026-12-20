"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, ArrowUpRight, LocateFixed, Search, MousePointer2, Minus, Pause, Play, Plus, X } from "lucide-react";
import { Flag } from "@railor/ui";
import { countryCurrency } from "../../../lib/price-destination";
import { viewForRoute } from "../../../lib/globe-geo";
import { PROVIDER_HUBS, type ProviderHub } from "../../../lib/provider-hubs";
import type { EngineRoute, GlobeEngine } from "../../app/world-globe-engine";
import styles from "./provider-globe.module.css";

const HOME_VIEW = { target: { lat: 26, lng: 45 }, distance: 3.45 };
const byCity = Object.fromEntries(PROVIDER_HUBS.map(hub => [hub.city, hub]));
const london = byCity.London!;
const mumbai = byCity.Mumbai!;
const featured = ["London", "Mumbai", "Dubai", "Lagos", "Nairobi", "Singapore"];
const HUBS = [...PROVIDER_HUBS].sort((a, b) => {
  const rank = (hub: ProviderHub) => featured.includes(hub.city) ? 1000 - featured.indexOf(hub.city) : hub.providers.length;
  return rank(b) - rank(a);
});
function corridor(a: ProviderHub, b: ProviderHub): EngineRoute {
  return { key: a.city + "-" + b.city, origin: a.city, destination: b.city, priced: true };
}
const background = [
  ["Dubai", "Singapore"], ["Lagos", "Nairobi"], ["London", "Dubai"],
  ["New York", "London"], ["Singapore", "Sydney"], ["Tokyo", "Manila"], ["Mexico City", "New York"],
].map(([a, b]) => corridor(byCity[a!]!, byCity[b!]!));

const countryNames = new Intl.DisplayNames(["en"], { type: "region" });
const companies = (count: number) => `${count} ${count === 1 ? "company" : "companies"}`;

/** Size of a pin with its name showing; the engine uses it to stop pins overlapping. */
function pinSize(hub: ProviderHub) {
  return { width: (hub.city.length + String(hub.providers.length).length) * 7.3 + 36, height: 36 };
}

export function ProviderGlobe() {
  const stageRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<GlobeEngine | null>(null);
  const pinRefs = useRef(new Map<string, HTMLElement>());
  const reducedRef = useRef(false);
  const [near, setNear] = useState(false);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [selected, setSelected] = useState<ProviderHub | null>(null);
  const [origin, setOrigin] = useState(london);
  const [destination, setDestination] = useState<ProviderHub | null>(mumbai);
  const [query, setQuery] = useState("");
  const [spinning, setSpinning] = useState(true);
  const [reduced, setReduced] = useState(false);
  const [limits, setLimits] = useState({ atMin: false, atMax: false });

  useEffect(() => {
    const query = window.matchMedia("(max-width: 767px), (prefers-reduced-motion: reduce)");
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
          centroids: byCity,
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
    const route = destination ? corridor(origin, destination) : null;
    const routes = route ? [route, ...background.filter(r => r.key !== route.key)] : background;
    engineRef.current?.setState({ routes, activeKey: null, featuredKey: route?.key, origin: null, destination: null, focus: null });
    const ordered = [...new Set([...(selected ? [selected] : []), origin, ...(destination ? [destination] : []), ...HUBS])];
    engineRef.current?.setPins(ordered.flatMap((hub) => {
      const element = pinRefs.current.get(hub.city);
      return element ? [{ element, lat: hub.lat, lng: hub.lng, ...pinSize(hub) }] : [];
    }));
  }, [status, selected, origin, destination]);

  useEffect(() => {
    engineRef.current?.setReducedMotion(reduced || !spinning);
    engineRef.current?.setAutoRotate(spinning && !selected);
  }, [spinning, selected, status, reduced]);

  function open(hub: ProviderHub) {
    setQuery("");
    if (!destination && hub !== origin) {
      setDestination(hub);
      setSelected(null);
      setSpinning(false);
      engineRef.current?.flyTo(viewForRoute(origin, hub));
      return;
    }
    setSelected(hub);
    engineRef.current?.flyTo({ target: hub, distance: 2.42 });
  }

  function reset() {
    setSelected(null);
    setQuery("");
    setOrigin(london);
    setDestination(mumbai);
    engineRef.current?.resetView();
  }

  const ready = status === "ready";
  const term = query.trim().toLowerCase();
  const results = term ? HUBS.flatMap(hub => {
    const provider = hub.providers.find(([, name]) => name.toLowerCase().includes(term));
    const match = (hub.city + " " + countryNames.of(hub.country)).toLowerCase().includes(term);
    return match || provider ? [{ hub, label: match ? hub.city : provider![1] + " · " + hub.city }] : [];
  }) : [];
  const from = countryCurrency(origin.country);
  const to = destination && countryCurrency(destination.country);
  const compare = destination && from && to && from !== to ? "/prices?" + new URLSearchParams({
    from, to, amount: "1000", country: origin.country, direction: "send", destinationCountry: destination.country,
  }) : null;

  return (
    <div className={styles.shell}>
      <header className={styles.header}>
        <strong><span>Railor</span> Provider map</strong>
        <div className={styles.search} onBlur={event => {
          if (!event.currentTarget.contains(event.relatedTarget as Node)) setQuery("");
        }}>
          <Search size={17} />
          <input type="search" placeholder="Search city or provider" aria-label="Search city or provider"
            value={query} onChange={event => setQuery(event.target.value)} onKeyDown={event => {
              if (event.key === "Escape") setQuery("");
              if (event.key === "Enter" && results[0]) open(results[0].hub);
            }} />
          {term && <div className={styles.matches} data-lenis-prevent>
            {results.map(({hub, label}) => <button key={hub.city} type="button" onMouseDown={e => e.preventDefault()} onClick={() => open(hub)}>
              <Flag code={hub.country} round size={18} /> {label}
            </button>)}
            {!results.length && <p>No matching city or provider.</p>}
          </div>}
        </div>
      </header>
      <div
        ref={stageRef}
        className={styles.stage}
        role="group"
        tabIndex={0}
        onKeyDown={event => {
          const engine = engineRef.current;
          if (!engine) return;
          const moves: Record<string, () => void> = {
            ArrowLeft: () => engine.rotateBy(-16, 0), ArrowRight: () => engine.rotateBy(16, 0),
            ArrowUp: () => engine.rotateBy(0, 12), ArrowDown: () => engine.rotateBy(0, -12),
            "+": () => engine.zoomBy(1.4), "-": () => engine.zoomBy(0.7), Home: reset,
          };
          if (moves[event.key]) { event.preventDefault(); moves[event.key]!(); }
        }}
        aria-label="Interactive payment provider map. Drag or use arrow keys to rotate. Pick a city to see its companies."
      >
        {HUBS.map((hub) => (
          <div
            key={hub.city}
            ref={(element) => { if (element) pinRefs.current.set(hub.city, element); else pinRefs.current.delete(hub.city); }}
            className={styles.pin}
            data-active={selected ? selected === hub : hub === origin || hub === destination}
            // Starts as a dot; the engine decides which names fit once it has placed the pin.
            data-compact="true"
          >
            <button type="button" onClick={() => open(hub)} aria-label={`${hub.city}: ${companies(hub.providers.length)}`} title={hub.city}>
              <span className={styles.dot} aria-hidden />
              <span className={styles.full}>
                {hub.city}
                <b>{hub.providers.length}</b>
              </span>
            </button>
          </div>
        ))}

        {status === "loading" ? <p className={styles.note} role="status">Loading the globe…</p> : null}
        {status === "error" ? (
          <p className={styles.note}>
            The globe needs WebGL, which this browser couldn’t start. <Link href="/providers">Browse providers</Link>
          </p>
        ) : null}

      </div>
      <footer className={styles.footer}>
        <span><MousePointer2 size={15} /> Drag to rotate</span>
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
      </footer>

      {selected ? (
        <aside className={styles.card} aria-label={`Companies headquartered in ${selected.city}`}>
          <header>
            <Flag code={selected.country} size={28} round />
            <div>
              <strong>{selected.city}</strong>
              <span>{countryNames.of(selected.country)} · {companies(selected.providers.length)}</span>
            </div>
            <button type="button" aria-label="Close" onClick={() => { setSelected(null); engineRef.current?.flyTo(destination ? viewForRoute(origin, destination) : HOME_VIEW); }}><X size={16} /></button>
          </header>
          <button type="button" className={styles.cta} onClick={() => {
            setOrigin(selected); setSelected(null); setDestination(null); setSpinning(false);
            engineRef.current?.flyTo({ target: selected, distance: HOME_VIEW.distance });
          }}>Start route here <ArrowRight size={17} /></button>
          {/* data-lenis-prevent: the smooth page scroll must not take the wheel from this list. */}
          <ul data-lenis-prevent>
            {selected.providers.map(([slug, name, profile]) => (
              <li key={slug}>
                {profile ? (
                  <Link href={`/providers/${slug}`}>
                    {name}
                    <ArrowUpRight size={14} aria-hidden />
                  </Link>
                ) : (
                  <span>{name}</span>
                )}
              </li>
            ))}
          </ul>
        </aside>
      ) : (
        <aside className={styles.route} aria-live="polite">
          <header>{destination ? "Selected route" : "Choose a destination"}
            <button type="button" aria-label={destination ? "Clear destination" : "Cancel route"} onClick={() => {
              if (destination) setDestination(null);
              else reset();
            }}><X size={17} /></button>
          </header>
          <h3>{origin.city} → {destination?.city ?? "…"}</h3>
          {destination ? <>
            <div className={styles.pair}>
              <Flag code={origin.country} size={25} round /> {from ?? origin.country}
              <ArrowRight size={20} />
              <Flag code={destination.country} size={25} round /> {to ?? destination.country}
            </div>
            {[origin, destination].map(hub => (
              <button className={styles.city} type="button" key={hub.city} onClick={() => open(hub)}>
                {hub.city}<span>{hub.providers.length} provider HQs</span>
              </button>
            ))}
            {compare ? <Link className={styles.cta} href={compare}>Compare this route <ArrowUpRight size={18} /></Link>
              : <p>Choose cities with different supported currencies to compare prices.</p>}
          </> : <p>Pick another city on the globe or search by city or provider.</p>}
        </aside>
      )}
    </div>
  );
}
