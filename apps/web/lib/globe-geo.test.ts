import { describe, expect, it } from "vitest";
import {
  angleBetween,
  arcHeight,
  arcPoints,
  decodeCountryId,
  encodeCountryId,
  ISO_NUMERIC_TO_ALPHA2,
  latLngToVector,
  vectorToLatLng,
  viewForCountry,
  viewForRoute,
} from "./globe-geo";

const india = { lat: 20.6, lng: 78.9 };
const usa = { lat: 39.8, lng: -98.6 };
const uk = { lat: 54.0, lng: -2.5 };

describe("globe geometry", () => {
  it("round-trips lat/lng through unit vectors and follows the texture orientation", () => {
    for (const point of [india, usa, uk, { lat: -33.9, lng: 151.2 }, { lat: 0, lng: 0 }]) {
      const back = vectorToLatLng(latLngToVector(point));
      expect(back.lat).toBeCloseTo(point.lat, 6);
      expect(back.lng).toBeCloseTo(point.lng, 6);
    }
    // lng 0 faces +x, lng -90 faces +z, north pole is +y: the equirectangular texture's left edge is lng -180.
    expect(latLngToVector({ lat: 0, lng: 0 })).toEqual([1, 0, -0]);
    const west = latLngToVector({ lat: 0, lng: -90 });
    expect(west[2]).toBeCloseTo(1, 9);
    expect(latLngToVector({ lat: 90, lng: 0 })[1]).toBeCloseTo(1, 9);
  });

  it("draws arcs that start and end on the surface and float above it in between", () => {
    const points = arcPoints(usa, india, 40);
    expect(points).toHaveLength(41);
    const first = points[0]!;
    const last = points.at(-1)!;
    expect(Math.hypot(...first)).toBeCloseTo(1.004, 3);
    expect(Math.hypot(...last)).toBeCloseTo(1.004, 3);
    const apex = Math.max(...points.map(point => Math.hypot(...point)));
    expect(apex).toBeGreaterThan(1.15);
    expect(vectorToLatLng(first).lng).toBeCloseTo(usa.lng, 4);
    expect(vectorToLatLng(last).lat).toBeCloseTo(india.lat, 4);
    // Longer corridors arc higher, but never absurdly so.
    expect(arcHeight(Math.PI)).toBeLessThanOrEqual(0.46);
    expect(arcHeight(0.1)).toBeLessThan(arcHeight(1.5));
  });

  it("survives near-antipodal and identical endpoints without producing NaN", () => {
    const antipode = arcPoints({ lat: 10, lng: 20 }, { lat: -10, lng: -160 }, 12);
    expect(antipode.flat().every(Number.isFinite)).toBe(true);
    const same = arcPoints(india, india, 8);
    expect(same.flat().every(Number.isFinite)).toBe(true);
  });

  it("frames a corridor between its endpoints and zooms out for longer ones", () => {
    const short = viewForRoute(uk, { lat: 51.2, lng: 10.4 });
    const long = viewForRoute(usa, india);
    expect(long.distance).toBeGreaterThan(short.distance);
    expect(short.distance).toBeGreaterThanOrEqual(1.75);
    expect(long.distance).toBeLessThanOrEqual(4);
    expect(angleBetween(short.target, { lat: 52.6, lng: 3.9 })).toBeLessThan(0.15);
    expect(viewForCountry(india).distance).toBeLessThan(long.distance);
  });

  it("encodes picking ids so blended edge pixels never decode to a country", () => {
    for (let id = 1; id <= 254; id += 1) {
      const [r, g] = encodeCountryId(id);
      expect(decodeCountryId(r, g)).toBe(id);
    }
    expect(decodeCountryId(0, 0)).toBe(0);
    // Blend of two valid ids (50/50) must be rejected.
    const [r1, g1] = encodeCountryId(40);
    const [r2, g2] = encodeCountryId(180);
    expect(decodeCountryId(Math.round((r1 + r2) / 2), Math.round((g1 + g2) / 2))).toBe(0);
  });

  it("maps the world-atlas numeric ids for compact payment hubs", () => {
    expect(ISO_NUMERIC_TO_ALPHA2["702"]).toBe("SG");
    expect(ISO_NUMERIC_TO_ALPHA2["344"]).toBe("HK");
    expect(ISO_NUMERIC_TO_ALPHA2["048"]).toBe("BH");
    expect(ISO_NUMERIC_TO_ALPHA2["356"]).toBe("IN");
    expect(new Set(Object.values(ISO_NUMERIC_TO_ALPHA2)).size).toBe(Object.keys(ISO_NUMERIC_TO_ALPHA2).length);
  });
});
