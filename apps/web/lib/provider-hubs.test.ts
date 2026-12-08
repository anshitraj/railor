import { describe, expect, it } from "vitest";
import { PROVIDER_HUBS } from "./provider-hubs";

describe("provider head-office cities on the home globe", () => {
  const providers = PROVIDER_HUBS.flatMap((hub) => hub.providers.map(([slug]) => slug));

  it("places each company once, in a city listed once", () => {
    expect(new Set(providers).size).toBe(providers.length);
    expect(new Set(PROVIDER_HUBS.map((hub) => hub.city)).size).toBe(PROVIDER_HUBS.length);
  });

  it("gives every city a real position and country", () => {
    for (const hub of PROVIDER_HUBS) {
      expect(Math.abs(hub.lat), hub.city).toBeLessThanOrEqual(90);
      expect(Math.abs(hub.lng), hub.city).toBeLessThanOrEqual(180);
      expect(hub.country, hub.city).toMatch(/^[A-Z]{2}$/);
      expect(hub.providers.length, hub.city).toBeGreaterThan(0);
    }
  });

  it("shows DashX first in Bengaluru", () => {
    expect(PROVIDER_HUBS.find((hub) => hub.city === "Bengaluru")?.providers[0]?.[0]).toBe("dashx");
  });
});
