import { describe, expect, it } from "vitest";
import { providerFacts } from "./provider-facts";

describe("IndusInd Bank product details", () => {
  it.each(["USD", "gbp"])("keeps retail terms out of INR business comparisons to %s", to => {
    const route = { from: "inr", to };
    const facts = providerFacts("market:indusind-bank", { ...route, profile: "business" });
    expect(facts?.fees?.lines[0]).toContain("SWIFT");
    expect(facts?.fees?.sources).toHaveLength(2);
    expect(facts?.paperwork?.lines[0]).toContain("Form A2");
    expect(facts?.delivery).toBeUndefined();
    expect(JSON.stringify(facts)).not.toMatch(/LRS|IndusFastRemit|TCS|250,000/);
    expect(providerFacts("indusind-bank", { ...route, profile: "personal" })?.limits?.lines[0]).toContain("LRS");
    expect(providerFacts("indusind-bank", route)).toBeNull();
    expect(providerFacts("indusind-bank", { ...route, profile: "freelancer" })).toBeNull();
    expect(providerFacts("indusind-bank", { ...route, to: "EUR", profile: "business" })).toBeNull();
  });
});
