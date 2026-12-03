import { describe, expect, it } from "vitest";
import { popularMatchups, rankSecondProviders, suggestedPeersFor, type CompareProviderOption } from "./provider-peers";

const SAMPLE: CompareProviderOption[] = [
  { value: "airwallex", label: "Airwallex", category: "Business FX", products: ["payout", "collection"], countryCount: 40, currencyCount: 60 },
  { value: "wise", label: "Wise", category: "Business FX", products: ["payout", "collection"], countryCount: 50, currencyCount: 40 },
  { value: "payoneer", label: "Payoneer", category: "Business FX", products: ["payout", "collection"], countryCount: 45, currencyCount: 30 },
  { value: "skydo", label: "Skydo", category: "India Export", products: ["collection"], countryCount: 10, currencyCount: 15 },
  { value: "payzoll", label: "PayZoll", category: "India Export", products: ["collection", "off_ramp"], countryCount: 10, currencyCount: 10 },
  { value: "coindcx", label: "CoinDCX", category: "Crypto Exchange", products: ["off_ramp"], countryCount: 1, currencyCount: 1 },
  { value: "wazirx", label: "WazirX", category: "Crypto Exchange", products: ["off_ramp"], countryCount: 1, currencyCount: 1 },
  { value: "zebra-bank", label: "Zebra Bank", category: "Local Bank", products: ["payout"], countryCount: 1, currencyCount: 1 },
];

describe("provider peer suggestions", () => {
  it("floats direct peers to the top when Airwallex is chosen first and excludes Airwallex itself", () => {
    const ranked = rankSecondProviders("airwallex", SAMPLE);
    expect(ranked.map(p => p.value)).not.toContain("airwallex");
    expect(ranked.slice(0, 2).map(p => p.value)).toEqual(["wise", "payoneer"]);
  });

  it("suggests Indian export peers for Skydo and Indian exchange peers for CoinDCX", () => {
    expect(suggestedPeersFor("skydo", SAMPLE, 2).map(p => p.value)[0]).toBe("payzoll");
    expect(suggestedPeersFor("coindcx", SAMPLE, 2).map(p => p.value)[0]).toBe("wazirx");
  });

  it("builds popular quick-start matchups filtered to available catalog providers", () => {
    const pairs = popularMatchups(SAMPLE, 4).map(([a, b]) => `${a.value}:${b.value}`);
    expect(pairs).toContain("airwallex:wise");
    expect(pairs).toContain("skydo:payzoll");
    expect(pairs).toContain("coindcx:wazirx");
  });
});
