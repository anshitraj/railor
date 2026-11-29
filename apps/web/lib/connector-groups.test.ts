import { describe, expect, it } from "vitest";
import { connectorBlurb, connectorGroup } from "./connector-groups";

describe("connector groups", () => {
  it("groups providers by what they do", () => {
    expect(connectorGroup({ name: "Circle", category: "Stablecoin infrastructure", description: "" })).toBe("stablecoin");
    expect(connectorGroup({ name: "ABN AMRO", category: "Bank", description: "" })).toBe("bank");
    expect(connectorGroup({ name: "Remitly", category: "Remittances", description: "" })).toBe("transfer");
    expect(connectorGroup({ name: "Airwallex", category: "Cross-border payments", description: "" })).toBe("business");
    expect(connectorGroup({ name: "Afriex", category: "Payment provider", description: "" })).toBe("other");
  });

  it("keeps blurbs to one clean sentence", () => {
    const base = { name: "X", category: "Payment provider" };
    expect(connectorBlurb({ ...base, description: "Global accounts for receiving funds. Also does more things." })).toBe("Global accounts for receiving funds");
    expect(connectorBlurb({ ...base, description: "Dated consumer prices supplied by Wise, not an authenticated business quote." })).toBe("Cross-border payment provider");
    expect(connectorBlurb({ name: "ABN AMRO", category: "Bank", description: "Dated consumer prices supplied by Wise." })).toBe("Bank transfers and international payments");
    expect(connectorBlurb({ ...base, description: "a ".repeat(80) }).length).toBeLessThanOrEqual(89);
  });
});
