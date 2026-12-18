import { decodeMapRoutes, encodeMapRoutes } from "../../lib/map-routes";
import { createElement } from "react";
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import type { GlobalRoute } from "@railor/core/route-map";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
}));

const { GlobalRouteMap, matchesRouteSearch } = await import("./global-route-map");
import { globeArc } from "./route-globe";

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
  it("renders the 3D globe shell with accessible controls, circular 1:1 flags, and excludes self-loops", () => {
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

    const variant = { ...routes[1]!, providers: [{ ...routes[1]!.providers[0]!, feeBps: 29 }] };
    const graph = [...routes, variant, routes[1]!];
    const decoded = decodeMapRoutes(encodeMapRoutes(graph));
    expect(decoded).toEqual(graph);
    expect(decoded[1]!.providers[0]).toBe(decoded[4]!.providers[0]);
    expect(decoded[1]!.providers[0]).not.toBe(decoded[3]!.providers[0]);

    const markup = renderToStaticMarkup(
      createElement(GlobalRouteMap, {
        routes: encodeMapRoutes(routes),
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

    expect(markup).toContain("Interactive 3D globe of payment corridors");
    expect(markup).not.toMatch(/Drag to rotate · Scroll to zoom|click any route or country|Documented coverage/i);
    expect(markup).toContain("Zoom in");
    expect(markup).toContain("Reset globe view");
    expect(markup).toContain("Preparing the globe");
    expect(markup).not.toContain("/brand/railor-logo");
    expect(markup).toContain("width:22px;height:22px");
    expect(markup).toContain("0.35%");
    expect(markup).toContain("0.3% + FX");
    expect(markup).toContain("24 providers");
    expect(markup).not.toContain("United States → United States");
    expect(markup).not.toContain("12 providers");
  });
});
