import { createElement } from "react";
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import type { GlobalRoute } from "@railor/core/route-map";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
}));

const { GlobalRouteMap, matchesRouteSearch } = await import("./global-route-map");
import { globeArc } from "./route-globe";
import {
  buildGeodesicPath,
  clampCamera,
  computeCameraForCountry,
  computeCameraForRoute,
  DEFAULT_CAMERA,
} from "./world-corridor-map";

describe("globe route geometry", () => {
  it("keeps origin and destination order across the international date line", () => {
    const offset = Math.PI / 180;
    const from: [number, number, number] = [Math.sin(offset), 0, -Math.cos(offset)];
    const to: [number, number, number] = [-Math.sin(offset), 0, -Math.cos(offset)];
    const points = globeArc(from, to, 12);

    expect(points[0]).toEqual(from);
    expect(points.at(-1)).toEqual(to);
    expect(points[6]![0]).toBeCloseTo(0);
    expect(points[6]![2]).toBeLessThan(-1);
  });
});

describe("world corridor map geometry & click-to-zoom camera", () => {
  it("zooms smoothly into clicked corridors, zooming closer for regional routes than intercontinental ones", () => {
    const ukToDeArc = buildGeodesicPath({ lat: 54, lng: -2 }, { lat: 51.2, lng: 10.4 });
    const usToInArc = buildGeodesicPath({ lat: 39, lng: -98 }, { lat: 22, lng: 79 });
    expect(ukToDeArc?.d).toMatch(/^M/);
    expect(usToInArc?.d).toMatch(/^M/);

    const regionalCam = computeCameraForRoute("GB", "DE", ukToDeArc);
    const intercontinentalCam = computeCameraForRoute("US", "IN", usToInArc);
    expect(regionalCam.scale).toBeGreaterThan(2.5);
    expect(intercontinentalCam.scale).toBeGreaterThan(DEFAULT_CAMERA.scale);
    expect(regionalCam.scale).toBeGreaterThan(intercontinentalCam.scale);
  });

  it("zooms into a clicked country and keeps camera clamped inside world bounds", () => {
    const indiaCam = computeCameraForCountry("IN");
    expect(indiaCam.scale).toBeGreaterThan(1.5);
    const clamped = clampCamera({ cx: -500, cy: 9999, scale: 2 });
    expect(clamped.cx).toBeGreaterThanOrEqual(240);
    expect(clamped.cy).toBeLessThanOrEqual(375);
  });

  it("splits Pacific antimeridian-crossing routes cleanly instead of drawing a slash across the map", () => {
    const usToJp = buildGeodesicPath({ lat: 39, lng: -98 }, { lat: 36.2, lng: 138.3 }, 40);
    expect(usToJp).not.toBeNull();
    // Crossing the ±180° antimeridian yields two distinct SVG M-subpaths.
    expect((usToJp!.d.match(/M/g) ?? []).length).toBeGreaterThanOrEqual(2);
  });
});

describe("route search", () => {
  it("respects the origin and destination when the query includes a direction", () => {
    expect(matchesRouteSearch("United States to India", "US USD United States", "IN INR India")).toBe(true);
    expect(matchesRouteSearch("United States to India", "IN INR India", "US USD United States")).toBe(false);
    expect(matchesRouteSearch("IN→US", "IN INR India", "US USD United States")).toBe(true);
    expect(matchesRouteSearch("USD to INR", "US USD United States", "IN INR India")).toBe(true);
    expect(matchesRouteSearch("India", "US USD United States", "IN INR India")).toBe(true);
  });
});

describe("GlobalRouteMap rendering", () => {
  it("renders real Natural Earth world polygons, circular 1:1 flags, zoom controls, and excludes self-loops", () => {
    const routes: GlobalRoute[] = [
      {
        entityCountry: "US",
        destinationCountry: "US",
        sourceCurrency: "USD",
        destinationCurrency: "USD",
        supported: 12,
        conditional: 0,
        best: { slug: "wise", name: "Wise" },
        providers: [],
        rankScore: 99,
        cheapest: { provider: { slug: "wise", name: "Wise" }, feeBps: 20, feeSummary: null },
        cheapestUnknownReason: null,
      },
      {
        entityCountry: "US",
        destinationCountry: "IN",
        sourceCurrency: "USD",
        destinationCurrency: "INR",
        supported: 24,
        conditional: 2,
        best: { slug: "dashx", name: "DashX" },
        providers: [{ slug: "dashx", name: "DashX", status: "supported", feeBps: 35 }],
        rankScore: 90,
        cheapest: { provider: { slug: "dashx", name: "DashX" }, feeBps: 35, feeSummary: "0.35% flat" },
        cheapestUnknownReason: null,
      },
      {
        entityCountry: "US",
        destinationCountry: "BR",
        sourceCurrency: "USD",
        destinationCurrency: "BRL",
        supported: 11,
        conditional: 0,
        best: { slug: "higlobe", name: "Higlobe" },
        providers: [{ slug: "higlobe", name: "Higlobe", status: "supported", feeBps: null, indicativeFeeBps: 30, feePartial: true }],
        rankScore: 80,
        cheapest: null,
        indicativeFee: { provider: { slug: "higlobe", name: "Higlobe" }, feeBps: 30, feeSummary: "0.30% FX spread" },
        cheapestUnknownReason: null,
      },
    ];

    const markup = renderToStaticMarkup(
      createElement(GlobalRouteMap, {
        routes,
        countries: [
          { code: "US", name: "United States" },
          { code: "IN", name: "India" },
          { code: "BR", name: "Brazil" },
        ],
        preset: "balanced",
        presets: [{ value: "balanced", label: "Balanced" }],
        providersChecked: 280,
        cheapestOverall: routes[1]!,
      }),
    );

    expect(markup).toContain("Interactive world payment corridor map");
    expect(markup).toContain("Zoom in");
    expect(markup).toContain("Reset world view");
    expect(markup).toContain("width:22px;height:22px");
    expect(markup).toContain("0.35%");
    expect(markup).toContain("0.3% + FX");
    expect(markup).toContain("24 providers");
    expect(markup).not.toContain("United States → United States");
    expect(markup).not.toContain("12 providers");
  });
});
