"use client";

import { useEffect, useMemo, useRef, useState, type PointerEvent, type WheelEvent } from "react";
import Link from "next/link";
import { geoGraticule, geoInterpolate, geoNaturalEarth1, geoPath, type GeoPermissibleObjects } from "d3-geo";
import { feature } from "topojson-client";
import worldAtlas from "world-atlas/countries-110m.json";
import { ArrowRight, ArrowUpRight, LocateFixed, Minus, Plus } from "lucide-react";
import { Flag } from "@railor/ui";
import { COUNTRY_CENTROIDS, type LatLng } from "@railor/core/geo";
import type { GlobalRoute } from "@railor/core/route-map";
import { routeKey } from "./route-globe";
import styles from "./global-route-map.module.css";

export const WORLD_WIDTH = 960;
export const WORLD_HEIGHT = 500;
const MIN_SCALE = 1;
const MAX_SCALE = 6;

export interface MapCamera {
  /** Center X in SVG viewBox space (0..960). */
  cx: number;
  /** Center Y in SVG viewBox space (0..500). */
  cy: number;
  /** Zoom factor (1 = full world, up to 6). */
  scale: number;
}

export const DEFAULT_CAMERA: MapCamera = {
  cx: WORLD_WIDTH / 2,
  cy: WORLD_HEIGHT / 2,
  scale: 1,
};

/** ISO 3166-1 numeric (world-atlas countries-110m.json) -> ISO 3166-1 alpha-2. */
const ISO_NUM_TO_ALPHA2: Record<string, string> = {
  "004": "AF", "008": "AL", "010": "AQ", "012": "DZ", "024": "AO", "031": "AZ", "032": "AR",
  "036": "AU", "040": "AT", "044": "BS", "050": "BD", "051": "AM", "056": "BE", "064": "BT",
  "068": "BO", "070": "BA", "072": "BW", "076": "BR", "084": "BZ", "090": "SB", "096": "BN",
  "100": "BG", "104": "MM", "108": "BI", "112": "BY", "116": "KH", "120": "CM", "124": "CA",
  "140": "CF", "144": "LK", "148": "TD", "152": "CL", "156": "CN", "158": "TW", "170": "CO",
  "178": "CG", "180": "CD", "188": "CR", "191": "HR", "192": "CU", "196": "CY", "203": "CZ",
  "204": "BJ", "208": "DK", "214": "DO", "218": "EC", "222": "SV", "226": "GQ", "231": "ET",
  "232": "ER", "233": "EE", "238": "FK", "242": "FJ", "246": "FI", "250": "FR", "260": "TF",
  "262": "DJ", "266": "GA", "268": "GE", "270": "GM", "275": "PS", "276": "DE", "288": "GH",
  "300": "GR", "304": "GL", "320": "GT", "324": "GN", "328": "GY", "332": "HT", "340": "HN",
  "348": "HU", "352": "IS", "356": "IN", "360": "ID", "364": "IR", "368": "IQ", "372": "IE",
  "376": "IL", "380": "IT", "384": "CI", "388": "JM", "392": "JP", "398": "KZ", "400": "JO",
  "404": "KE", "408": "KP", "410": "KR", "414": "KW", "417": "KG", "418": "LA", "422": "LB",
  "426": "LS", "428": "LV", "430": "LR", "434": "LY", "440": "LT", "442": "LU", "450": "MG",
  "454": "MW", "458": "MY", "466": "ML", "478": "MR", "484": "MX", "496": "MN", "498": "MD",
  "499": "ME", "504": "MA", "508": "MZ", "512": "OM", "516": "NA", "524": "NP", "528": "NL",
  "540": "NC", "548": "VU", "554": "NZ", "558": "NI", "562": "NE", "566": "NG", "578": "NO",
  "586": "PK", "591": "PA", "598": "PG", "600": "PY", "604": "PE", "608": "PH", "616": "PL",
  "620": "PT", "624": "GW", "626": "TL", "630": "PR", "634": "QA", "642": "RO", "643": "RU",
  "646": "RW", "682": "SA", "686": "SN", "688": "RS", "694": "SL", "703": "SK", "704": "VN",
  "705": "SI", "706": "SO", "710": "ZA", "716": "ZW", "724": "ES", "728": "SS", "729": "SD",
  "732": "EH", "740": "SR", "748": "SZ", "752": "SE", "756": "CH", "760": "SY", "762": "TJ",
  "764": "TH", "768": "TG", "780": "TT", "784": "AE", "788": "TN", "792": "TR", "795": "TM",
  "800": "UG", "804": "UA", "807": "MK", "818": "EG", "826": "GB", "834": "TZ", "840": "US",
  "854": "BF", "858": "UY", "860": "UZ", "862": "VE", "887": "YE", "894": "ZM",
};

interface WorldCountryShape {
  id: string;
  alpha2: string | null;
  name: string;
  d: string;
  bounds: [[number, number], [number, number]];
}

interface AtlasFeature {
  type: "Feature";
  id?: string | number;
  properties?: { name?: string };
  geometry: GeoPermissibleObjects;
}

interface AtlasFeatureCollection {
  type: "FeatureCollection";
  features: AtlasFeature[];
}

// Precompute Natural Earth 1 projection & country vector paths once at module load.
const atlas = worldAtlas as unknown as Parameters<typeof feature>[0] & {
  objects: { countries: Parameters<typeof feature>[1] };
};
const rawCountries = feature(atlas, atlas.objects.countries) as unknown as AtlasFeatureCollection;
const populatedFeatures = rawCountries.features.filter((f: AtlasFeature) => String(f.id ?? "").padStart(3, "0") !== "010");
const populatedCollection = { type: "FeatureCollection" as const, features: populatedFeatures } as unknown as GeoPermissibleObjects;

const projection = geoNaturalEarth1().fitExtent(
  [
    [18, 22],
    [WORLD_WIDTH - 18, WORLD_HEIGHT - 18],
  ],
  populatedCollection,
);
const pathGen = geoPath(projection);
const GRATICULE_PATH = pathGen(geoGraticule().step([30, 30])()) ?? "";
const SPHERE_PATH = pathGen({ type: "Sphere" }) ?? "";

const WORLD_COUNTRIES: WorldCountryShape[] = populatedFeatures
  .map((f: AtlasFeature, idx: number): WorldCountryShape => {
    const padded = String(f.id ?? "").padStart(3, "0");
    const geo = f as unknown as GeoPermissibleObjects;
    const d = pathGen(geo) ?? "";
    const bounds = pathGen.bounds(geo);
    return {
      id: padded || `geo-${idx}`,
      alpha2: ISO_NUM_TO_ALPHA2[padded] ?? null,
      name: f.properties?.name ?? padded,
      d,
      bounds,
    };
  })
  .filter((c: WorldCountryShape) => c.d.length > 0);

const COUNTRY_BOUNDS_BY_CODE = new Map<string, [[number, number], [number, number]]>();
for (const c of WORLD_COUNTRIES) {
  if (c.alpha2) COUNTRY_BOUNDS_BY_CODE.set(c.alpha2, c.bounds);
}

export function projectLatLng(point: LatLng): [number, number] | null {
  const projected = projection([point.lng, point.lat]);
  return projected ? [projected[0], projected[1]] : null;
}

const PROJECTED_CENTROIDS: Record<string, [number, number]> = {};
for (const [code, loc] of Object.entries(COUNTRY_CENTROIDS)) {
  const pt = projectLatLng(loc);
  if (pt) PROJECTED_CENTROIDS[code] = pt;
}

export interface ProjectedArc {
  /** SVG path string (automatically split across the antimeridian when crossing the Pacific). */
  d: string;
  /** Longest continuous segment for smooth bead motion and arrowhead placement. */
  points: Array<[number, number]>;
  /** Bounding box of the route arc in SVG space. */
  bounds: { minX: number; minY: number; maxX: number; maxY: number };
}

/** Builds a smooth geodesic corridor arc on the Natural Earth projection, splitting cleanly at the antimeridian. */
export function buildGeodesicPath(from: LatLng, to: LatLng, steps = 36): ProjectedArc | null {
  const interp = geoInterpolate([from.lng, from.lat], [to.lng, to.lat]);
  const raw: Array<[number, number]> = [];
  for (let i = 0; i <= steps; i++) {
    const [lng, lat] = interp(i / steps);
    const pt = projection([lng, lat]);
    if (pt) raw.push([pt[0], pt[1]]);
  }
  if (raw.length < 2) return null;

  // Split segments if the great-circle crosses the ±180° antimeridian (large horizontal jump).
  const chunks: Array<Array<[number, number]>> = [[]];
  for (const pt of raw) {
    const current = chunks[chunks.length - 1]!;
    const prev = current[current.length - 1];
    if (prev && Math.abs(pt[0] - prev[0]) > WORLD_WIDTH * 0.42) {
      chunks.push([pt]);
    } else {
      current.push(pt);
    }
  }

  // Add subtle cartographic bow on short single-chunk arcs so close neighbors (e.g. GB -> DE) read clearly.
  const first = raw[0]!;
  const last = raw[raw.length - 1]!;
  const straightDist = Math.hypot(last[0] - first[0], last[1] - first[1]);
  if (chunks.length === 1 && straightDist > 1 && straightDist < 190) {
    const bow = Math.min(26, Math.max(8, straightDist * 0.22));
    const nx = -(last[1] - first[1]) / straightDist;
    const ny = (last[0] - first[0]) / straightDist;
    // Prefer arcing gently poleward (upward in screen space) for visual clarity.
    const sign = ny <= 0 ? 1 : -1;
    const lifted = chunks[0]!.map((pt, i) => {
      const t = i / (chunks[0]!.length - 1);
      const lift = Math.sin(Math.PI * t) * bow * sign;
      return [pt[0] + nx * lift, pt[1] + ny * lift] as [number, number];
    });
    chunks[0] = lifted;
  }

  const validChunks = chunks.filter((c) => c.length >= 2);
  if (!validChunks.length) return null;

  const d = validChunks
    .map((chunk) =>
      chunk
        .map(([x, y], i) => `${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`)
        .join(" "),
    )
    .join(" ");

  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const chunk of validChunks) {
    for (const [x, y] of chunk) {
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
    }
  }

  const primaryChunk = validChunks.reduce((best, cur) => (cur.length >= best.length ? cur : best), validChunks[0]!);
  return { d, points: primaryChunk, bounds: { minX, minY, maxX, maxY } };
}

export function clampCamera(cam: MapCamera): MapCamera {
  const scale = Math.max(MIN_SCALE, Math.min(MAX_SCALE, cam.scale));
  const halfW = WORLD_WIDTH / (2 * scale);
  const halfH = WORLD_HEIGHT / (2 * scale);
  const cx = Math.max(halfW, Math.min(WORLD_WIDTH - halfW, cam.cx));
  const cy = Math.max(halfH, Math.min(WORLD_HEIGHT - halfH, cam.cy));
  return { cx, cy, scale };
}

/** Computes a smoothly framed zoom camera for a selected origin -> destination corridor. */
export function computeCameraForRoute(originCode: string, destinationCode: string, arc?: ProjectedArc | null): MapCamera {
  const from = PROJECTED_CENTROIDS[originCode];
  const to = PROJECTED_CENTROIDS[destinationCode];
  if (!from || !to) return DEFAULT_CAMERA;

  // Antimeridian-crossing routes span both edges of the flat projection: keep a zoomed-out panoramic framing.
  if (Math.abs(from[0] - to[0]) > WORLD_WIDTH * 0.58) {
    return clampCamera({ cx: WORLD_WIDTH / 2, cy: (from[1] + to[1]) / 2, scale: 1.18 });
  }

  const minX = arc ? Math.min(from[0], to[0], arc.bounds.minX) : Math.min(from[0], to[0]);
  const maxX = arc ? Math.max(from[0], to[0], arc.bounds.maxX) : Math.max(from[0], to[0]);
  const minY = arc ? Math.min(from[1], to[1], arc.bounds.minY) : Math.min(from[1], to[1]);
  const maxY = arc ? Math.max(from[1], to[1], arc.bounds.maxY) : Math.max(from[1], to[1]);

  const spanX = Math.max(70, maxX - minX);
  const spanY = Math.max(55, maxY - minY);
  // Leave comfortable framing margins (~36% horizontal, ~46% vertical including floating route HUD at bottom).
  const scaleX = (WORLD_WIDTH * 0.62) / spanX;
  const scaleY = (WORLD_HEIGHT * 0.54) / spanY;
  const scale = Math.max(1.55, Math.min(4.6, Math.min(scaleX, scaleY)));
  // Shift focus slightly downward so the route sits cleanly above the bottom-left route HUD card.
  const cyOffset = (WORLD_HEIGHT * 0.06) / scale;
  return clampCamera({
    cx: (minX + maxX) / 2,
    cy: (minY + maxY) / 2 + cyOffset,
    scale,
  });
}

/** Computes a regional zoom camera when focusing a single country on the map. */
export function computeCameraForCountry(code: string): MapCamera {
  const pt = PROJECTED_CENTROIDS[code];
  if (!pt) return DEFAULT_CAMERA;
  const bounds = COUNTRY_BOUNDS_BY_CODE.get(code);
  if (bounds) {
    const spanX = Math.max(40, bounds[1][0] - bounds[0][0]);
    const spanY = Math.max(30, bounds[1][1] - bounds[0][1]);
    if (spanX < WORLD_WIDTH * 0.5) {
      const scale = Math.max(1.75, Math.min(3.1, Math.min((WORLD_WIDTH * 0.42) / spanX, (WORLD_HEIGHT * 0.42) / spanY)));
      return clampCamera({ cx: pt[0], cy: pt[1], scale });
    }
  }
  return clampCamera({ cx: pt[0], cy: pt[1], scale: 2.35 });
}

const formatFee = (bps: number) => `${(bps / 100).toLocaleString("en-US", { maximumFractionDigits: 2 })}%`;

export function WorldCorridorMap({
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
  const containerRef = useRef<HTMLDivElement>(null);
  const [camera, setCamera] = useState<MapCamera>(DEFAULT_CAMERA);
  const cameraRef = useRef<MapCamera>(DEFAULT_CAMERA);
  const animRef = useRef<number>(0);
  const dragRef = useRef<{ startX: number; startY: number; startCam: MapCamera; moved: boolean } | null>(null);
  const [dragging, setDragging] = useState(false);
  const [hoveredCountry, setHoveredCountry] = useState<{ code: string; x: number; y: number } | null>(null);
  const [hoveredRoute, setHoveredRoute] = useState<string | null>(null);
  const [reducedMotion, setReducedMotion] = useState(false);

  const activeKey = selected ? routeKey(selected) : null;
  const originCode = selected?.entityCountry ?? null;
  const destinationCode = selected?.destinationCountry ?? null;

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReducedMotion(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  const animateCameraTo = (next: MapCamera) => {
    const clamped = clampCamera(next);
    if (animRef.current) cancelAnimationFrame(animRef.current);
    if (reducedMotion) {
      cameraRef.current = clamped;
      setCamera(clamped);
      return;
    }
    const start = { ...cameraRef.current };
    const startAt = performance.now();
    const duration = 520;
    const step = (now: number) => {
      const t = Math.min(1, (now - startAt) / duration);
      const ease = 1 - Math.pow(1 - t, 3);
      const cur: MapCamera = {
        cx: start.cx + (clamped.cx - start.cx) * ease,
        cy: start.cy + (clamped.cy - start.cy) * ease,
        scale: start.scale + (clamped.scale - start.scale) * ease,
      };
      cameraRef.current = cur;
      setCamera(cur);
      if (t < 1) {
        animRef.current = requestAnimationFrame(step);
      } else {
        animRef.current = 0;
      }
    };
    animRef.current = requestAnimationFrame(step);
  };

  useEffect(() => {
    return () => {
      if (animRef.current) cancelAnimationFrame(animRef.current);
    };
  }, []);

  const countryCorridorCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const r of routes) {
      counts.set(r.entityCountry, (counts.get(r.entityCountry) ?? 0) + 1);
      counts.set(r.destinationCountry, (counts.get(r.destinationCountry) ?? 0) + 1);
    }
    return counts;
  }, [routes]);

  const arcs = useMemo(() => {
    const packed = routes.length > 120;
    return routes.flatMap((route) => {
      const from = COUNTRY_CENTROIDS[route.entityCountry];
      const to = COUNTRY_CENTROIDS[route.destinationCountry];
      if (!from || !to || route.entityCountry === route.destinationCountry) return [];
      const key = routeKey(route);
      const arc = buildGeodesicPath(from, to, key === activeKey ? 44 : packed ? 18 : 30);
      if (!arc) return [];
      return [{ route, key, arc, priced: Boolean(route.cheapest) }];
    });
  }, [routes, activeKey]);

  const activeArc = useMemo(() => arcs.find((a) => a.key === activeKey) ?? null, [arcs, activeKey]);

  // Automatically zoom in when a route or country focus changes, and zoom back out on reset.
  useEffect(() => {
    if (selected) {
      const target = computeCameraForRoute(selected.entityCountry, selected.destinationCountry, activeArc?.arc);
      animateCameraTo(target);
    } else if (focus) {
      animateCameraTo(computeCameraForCountry(focus));
    } else {
      animateCameraTo(DEFAULT_CAMERA);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeKey, focus]);

  const activeHubCodes = useMemo(() => {
    const set = new Set<string>();
    for (const r of routes) {
      if (PROJECTED_CENTROIDS[r.entityCountry]) set.add(r.entityCountry);
      if (PROJECTED_CENTROIDS[r.destinationCountry]) set.add(r.destinationCountry);
    }
    if (originCode && PROJECTED_CENTROIDS[originCode]) set.add(originCode);
    if (destinationCode && PROJECTED_CENTROIDS[destinationCode]) set.add(destinationCode);
    if (focus && PROJECTED_CENTROIDS[focus]) set.add(focus);
    return [...set];
  }, [routes, originCode, destinationCode, focus]);

  // Arrowhead geometry for the active route.
  const arrowPoints = useMemo(() => {
    if (!activeArc || activeArc.arc.points.length < 2) return null;
    const pts = activeArc.arc.points;
    const end = pts[pts.length - 1]!;
    const prev = pts[pts.length - 2]!;
    const angle = Math.atan2(end[1] - prev[1], end[0] - prev[0]);
    const inv = 1 / camera.scale;
    const tipX = end[0] - Math.cos(angle) * 6 * inv;
    const tipY = end[1] - Math.sin(angle) * 6 * inv;
    const len = 7.5 * inv;
    const spread = 0.48;
    const leftX = tipX - Math.cos(angle - spread) * len;
    const leftY = tipY - Math.sin(angle - spread) * len;
    const rightX = tipX - Math.cos(angle + spread) * len;
    const rightY = tipY - Math.sin(angle + spread) * len;
    return `${leftX.toFixed(2)},${leftY.toFixed(2)} ${tipX.toFixed(2)},${tipY.toFixed(2)} ${rightX.toFixed(2)},${rightY.toFixed(2)}`;
  }, [activeArc, camera.scale]);

  function zoomBy(factor: number, anchor?: { clientX: number; clientY: number }) {
    if (animRef.current) {
      cancelAnimationFrame(animRef.current);
      animRef.current = 0;
    }
    const current = cameraRef.current;
    const nextScale = Math.max(MIN_SCALE, Math.min(MAX_SCALE, current.scale * factor));
    let nextCam: MapCamera = { ...current, scale: nextScale };

    if (anchor && containerRef.current) {
      const rect = containerRef.current.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        const relX = (anchor.clientX - rect.left) / rect.width - 0.5;
        const relY = (anchor.clientY - rect.top) / rect.height - 0.5;
        const viewW = WORLD_WIDTH / current.scale;
        const viewH = WORLD_HEIGHT / current.scale;
        const worldX = current.cx + relX * viewW;
        const worldY = current.cy + relY * viewH;
        const nextViewW = WORLD_WIDTH / nextScale;
        const nextViewH = WORLD_HEIGHT / nextScale;
        nextCam = {
          cx: worldX - relX * nextViewW,
          cy: worldY - relY * nextViewH,
          scale: nextScale,
        };
      }
    }

    const clamped = clampCamera(nextCam);
    cameraRef.current = clamped;
    setCamera(clamped);
  }

  function handleWheel(event: WheelEvent<HTMLDivElement>) {
    if (Math.abs(event.deltaY) < 2) return;
    event.preventDefault();
    const factor = event.deltaY < 0 ? 1.24 : 0.8;
    zoomBy(factor, { clientX: event.clientX, clientY: event.clientY });
  }

  function handlePointerDown(event: PointerEvent<SVGSVGElement>) {
    if (event.button !== 0) return;
    if (animRef.current) {
      cancelAnimationFrame(animRef.current);
      animRef.current = 0;
    }
    dragRef.current = {
      startX: event.clientX,
      startY: event.clientY,
      startCam: { ...cameraRef.current },
      moved: false,
    };
  }

  function handlePointerMove(event: PointerEvent<SVGSVGElement>) {
    const drag = dragRef.current;
    if (!drag || !containerRef.current) return;
    const dxPx = event.clientX - drag.startX;
    const dyPx = event.clientY - drag.startY;
    if (!drag.moved && Math.hypot(dxPx, dyPx) < 5) return;
    drag.moved = true;
    if (!dragging) setDragging(true);
    const rect = containerRef.current.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const dxWorld = (dxPx / rect.width) * (WORLD_WIDTH / drag.startCam.scale);
    const dyWorld = (dyPx / rect.height) * (WORLD_HEIGHT / drag.startCam.scale);
    const clamped = clampCamera({
      cx: drag.startCam.cx - dxWorld,
      cy: drag.startCam.cy - dyWorld,
      scale: drag.startCam.scale,
    });
    cameraRef.current = clamped;
    setCamera(clamped);
  }

  function handlePointerUp() {
    dragRef.current = null;
    if (dragging) setDragging(false);
  }

  function updateHoverPos(code: string, event: PointerEvent<SVGElement>) {
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    setHoveredCountry({
      code,
      x: event.clientX - rect.left,
      y: event.clientY - rect.top,
    });
  }

  const viewBox = `${(camera.cx - WORLD_WIDTH / (2 * camera.scale)).toFixed(2)} ${(camera.cy - WORLD_HEIGHT / (2 * camera.scale)).toFixed(2)} ${(WORLD_WIDTH / camera.scale).toFixed(2)} ${(WORLD_HEIGHT / camera.scale).toFixed(2)}`;
  const invScale = 1 / camera.scale;
  const packed = arcs.length > 90;
  const isZoomed = camera.scale > 1.06;

  const compareHref = selected && selected.sourceCurrency && selected.destinationCurrency
    ? `/app/prices?${new URLSearchParams({
        from: selected.sourceCurrency,
        to: selected.destinationCurrency,
        amount: "1000",
        ...(selected.destinationCountry ? { toCountry: selected.destinationCountry } : {}),
      })}`
    : "/app/prices";

  return (
    <div
      ref={containerRef}
      className={styles.mapStage}
      data-dragging={dragging || undefined}
      onWheel={handleWheel}
      onPointerLeave={() => {
        setHoveredCountry(null);
        setHoveredRoute(null);
      }}
    >
      <svg
        className={styles.mapSvg}
        viewBox={viewBox}
        role="img"
        aria-label="Interactive world payment corridor map"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
      >
        <defs>
          <radialGradient id="railor-atlas-ocean" cx="48%" cy="42%" r="65%">
            <stop offset="0%" stopColor="#f1f5f8" />
            <stop offset="100%" stopColor="#e4ecf1" />
          </radialGradient>
          <linearGradient id="railor-active-arc" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#c94a1f" />
            <stop offset="55%" stopColor="#e0652f" />
            <stop offset="100%" stopColor="#15803d" />
          </linearGradient>
        </defs>

        {/* Ocean sphere & subtle cartographic graticule */}
        <path d={SPHERE_PATH} fill="url(#railor-atlas-ocean)" stroke="#cfd8df" strokeWidth={0.8} vectorEffect="non-scaling-stroke" />
        <path d={GRATICULE_PATH} fill="none" stroke="#d5dfe6" strokeWidth={0.5} vectorEffect="non-scaling-stroke" />

        {/* Real Natural Earth country polygons */}
        <g>
          {WORLD_COUNTRIES.map((country) => {
            const code = country.alpha2;
            const covered = Boolean(code && countryCorridorCounts.has(code));
            const isOrigin = Boolean(code && code === originCode);
            const isDest = Boolean(code && code === destinationCode);
            const isFocus = Boolean(code && !selected && code === focus);
            const isHover = Boolean(code && hoveredCountry?.code === code);
            const state = isOrigin
              ? "origin"
              : isDest
                ? "destination"
                : isFocus
                  ? "focus"
                  : isHover && covered
                    ? "hover"
                    : covered
                      ? "covered"
                      : "base";
            return (
              <path
                key={country.id}
                d={country.d}
                className={styles.countryPoly}
                data-state={state}
                vectorEffect="non-scaling-stroke"
                onPointerMove={(event) => {
                  if (code && covered) updateHoverPos(code, event);
                }}
                onPointerLeave={() => {
                  if (code && hoveredCountry?.code === code) setHoveredCountry(null);
                }}
                onClick={() => {
                  if (dragRef.current?.moved) return;
                  if (code && covered) onCountry(code);
                }}
              />
            );
          })}
        </g>

        {/* Background cross-border route arcs */}
        <g>
          {arcs.map(({ key, arc, priced }) => {
            if (key === activeKey) return null;
            const isHovered = hoveredRoute === key;
            return (
              <g key={key}>
                <path
                  d={arc.d}
                  fill="none"
                  stroke={isHovered ? "#c94a1f" : priced ? "#d96236" : "#5e8797"}
                  strokeWidth={isHovered ? 2.2 : packed ? 0.85 : 1.35}
                  strokeOpacity={isHovered ? 0.95 : activeKey ? 0.16 : packed ? 0.34 : 0.62}
                  strokeLinecap="round"
                  vectorEffect="non-scaling-stroke"
                  style={{ pointerEvents: "none" }}
                />
                {/* Generous invisible hit path for effortless clicking */}
                <path
                  d={arc.d}
                  fill="none"
                  stroke="transparent"
                  strokeWidth={10}
                  vectorEffect="non-scaling-stroke"
                  style={{ cursor: "pointer" }}
                  onPointerEnter={() => setHoveredRoute(key)}
                  onPointerLeave={() => setHoveredRoute((prev) => (prev === key ? null : prev))}
                  onClick={(event) => {
                    event.stopPropagation();
                    if (dragRef.current?.moved) return;
                    onRoute(key);
                  }}
                />
              </g>
            );
          })}
        </g>

        {/* Active selected corridor arc with luminous halo, arrowhead & live flow pulse */}
        {activeArc ? (
          <g className={styles.activeArcGroup}>
            <path
              d={activeArc.arc.d}
              fill="none"
              stroke="#e86f3a"
              strokeWidth={7}
              strokeOpacity={0.22}
              strokeLinecap="round"
              vectorEffect="non-scaling-stroke"
            />
            <path
              d={activeArc.arc.d}
              fill="none"
              stroke="url(#railor-active-arc)"
              strokeWidth={2.75}
              strokeLinecap="round"
              vectorEffect="non-scaling-stroke"
            />
            {arrowPoints ? <polygon points={arrowPoints} fill="#15803d" /> : null}
            {!reducedMotion ? (
              <circle r={4 * invScale} fill="#ffffff" stroke="#c94a1f" strokeWidth={1.8 * invScale}>
                <animateMotion dur="2.6s" repeatCount="indefinite" path={activeArc.arc.d} />
              </circle>
            ) : null}
          </g>
        ) : null}

        {/* Interactive country hub dots (especially vital for compact hubs like SG, HK, AE, BH) */}
        <g>
          {activeHubCodes.map((code) => {
            const pt = PROJECTED_CENTROIDS[code];
            if (!pt) return null;
            const isOrigin = code === originCode;
            const isDest = code === destinationCode;
            const isFocus = !selected && code === focus;
            const isPrimary = isOrigin || isDest || isFocus;
            const r = (isPrimary ? 4.8 : 2.6) * invScale;
            return (
              <g
                key={code}
                transform={`translate(${pt[0].toFixed(2)}, ${pt[1].toFixed(2)})`}
                className={styles.hubPin}
                onPointerMove={(event) => updateHoverPos(code, event)}
                onPointerLeave={() => setHoveredCountry((prev) => (prev?.code === code ? null : prev))}
                onClick={(event) => {
                  event.stopPropagation();
                  if (dragRef.current?.moved) return;
                  onCountry(code);
                }}
              >
                {isPrimary ? (
                  <circle
                    r={9.5 * invScale}
                    fill={isDest ? "rgba(21, 128, 61, 0.14)" : "rgba(201, 74, 31, 0.15)"}
                    stroke={isDest ? "#15803d" : "#c94a1f"}
                    strokeWidth={1.1 * invScale}
                  />
                ) : null}
                <circle
                  r={r}
                  fill={isDest ? "#15803d" : isOrigin || isFocus ? "#c94a1f" : "#2f4e59"}
                  stroke="#fffdf9"
                  strokeWidth={(isPrimary ? 1.8 : 1.1) * invScale}
                  opacity={activeKey && !isPrimary ? 0.35 : 1}
                />
                {isPrimary ? (
                  <g transform={`translate(${(10 * invScale).toFixed(2)}, ${(-8 * invScale).toFixed(2)}) scale(${invScale.toFixed(4)})`}>
                    <rect
                      x={-4}
                      y={-12}
                      rx={6}
                      ry={6}
                      width={Math.max(42, countryName(code).length * 6.5 + 28)}
                      height={19}
                      fill="#fffdf9"
                      stroke={isDest ? "#15803d" : "#c94a1f"}
                      strokeWidth={1}
                      opacity={0.96}
                    />
                    <text x={4} y={1} fill="#151310" fontSize={10.5} fontWeight={700} fontFamily="var(--font-sans, sans-serif)">
                      {code} · {countryName(code)}
                    </text>
                  </g>
                ) : null}
              </g>
            );
          })}
        </g>
      </svg>

      {/* Hover country pill tooltip */}
      {hoveredCountry && !dragging ? (
        <div
          className={styles.mapTooltip}
          style={{
            left: `${Math.min(Math.max(hoveredCountry.x + 14, 12), (containerRef.current?.clientWidth ?? 600) - 185)}px`,
            top: `${Math.max(hoveredCountry.y - 42, 10)}px`,
          }}
          aria-hidden="true"
        >
          <Flag code={hoveredCountry.code} size={16} round />
          <div>
            <strong>{countryName(hoveredCountry.code)}</strong>
            <span>{countryCorridorCounts.get(hoveredCountry.code) ?? 0} corridors · Click to zoom</span>
          </div>
        </div>
      ) : null}

      {/* Floating zoomed route card when a corridor is selected */}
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
            <button
              type="button"
              className={styles.routeHudReset}
              onClick={() => {
                onClearSelection();
                animateCameraTo(DEFAULT_CAMERA);
              }}
            >
              Reset view
            </button>
          </div>
        </div>
      ) : null}

      {/* Editorial zoom controls */}
      <div className={styles.zoomControls} role="group" aria-label="Map zoom controls">
        <button type="button" aria-label="Zoom in" onClick={() => zoomBy(1.38)}>
          <Plus size={15} />
        </button>
        <button type="button" aria-label="Zoom out" disabled={camera.scale <= MIN_SCALE + 0.01} onClick={() => zoomBy(0.72)}>
          <Minus size={15} />
        </button>
        <button
          type="button"
          aria-label="Reset world view"
          title="Reset world view"
          disabled={!isZoomed && !selected && !focus}
          onClick={() => {
            onClearSelection();
            animateCameraTo(DEFAULT_CAMERA);
          }}
        >
          <LocateFixed size={15} />
        </button>
      </div>
    </div>
  );
}
