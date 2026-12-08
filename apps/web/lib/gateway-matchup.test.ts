import { describe, expect, it } from "vitest";
import { GATEWAY_COMPANIES, gatewayCompany, gatewayMatchup, matchupPath, parseMatchup, POPULAR_MATCHUPS } from "./gateway-matchup";
import { routeCard } from "./shared-comparison-summary";
import { condenseComparisonFact } from "./compare-presets";
import { NEEDS_CONFIRMATION, type RouteComparison } from "./route-comparison-model";

const pair = (a: string, b: string) => gatewayMatchup(gatewayCompany(a)!, gatewayCompany(b)!);

describe("matchup links", () => {
  it("reads back every pair it can write", () => {
    for (const a of GATEWAY_COMPANIES) {
      for (const b of GATEWAY_COMPANIES) {
        const parsed = parseMatchup(matchupPath(a.slug, b.slug).replace("/vs/", ""));
        if (a === b) expect(parsed).toBeNull();
        else expect(parsed).toEqual([a, b]);
      }
    }
    expect(parseMatchup("cashfree-vs-nobody")).toBeNull();
    for (const [a, b] of POPULAR_MATCHUPS) expect(parseMatchup(`${a}-vs-${b}`)).not.toBeNull();
  });
});

describe("gateway matchups", () => {
  it("says when two gateways share no market, and still shows both", () => {
    const matchup = pair("cashfree", "paystrax");
    expect(matchup.verdict).toBe("No market in common: Cashfree is listed for India; Paystrax for the UK.");
    expect(matchup.sections.map((section) => section.title)).toEqual(["India", "UK"]);
    expect(matchup.card[1]).toMatchObject({ a: "India UPI: 1.95% + 18% GST", b: "UK: quoted per business" });
    expect(matchup.sections.flatMap((section) => section.rows).some((row) => row.better)).toBe(false);
  });

  it("states the money difference when the fees are like for like", () => {
    const matchup = pair("razorpay", "cashfree");
    expect(matchup.verdict).toBe("India, UPI: Cashfree costs INR 1.18 less than Razorpay on INR 2,000.");
    expect(matchup.sections[0]!.rows[0]).toMatchObject({ better: "b" });
  });

  it("does not call a winner when one publishes no rate", () => {
    const matchup = pair("stripe", "paystrax");
    expect(matchup.verdict).toContain("Paystrax publishes no rates");
    expect(matchup.sections.find((section) => section.market === "GB")!.rows.some((row) => row.better)).toBe(false);
  });
});

describe("share card for a provider comparison", () => {
  it("keeps only real differences and marks what is unconfirmed", () => {
    const candidate = (name: string, facts: Array<[string, string]>) => ({ slug: name.toLowerCase(), name, category: "x", website: null, verdict: "overview" as const, reason: "", advantages: [], considerations: [], sources: [], facts: facts.map(([label, value]) => ({ label, value })) });
    const comparison: RouteComparison = {
      mode: "general",
      request: { providers: ["wise", "remitly"], customerType: "business" },
      origin: null,
      destination: null,
      productLabel: null,
      checkedAt: "2026-12-09T10:00:00Z",
      candidates: [candidate("Wise", [["Fee", "From 0.57%"], ["Speed", "Same day"], ["Same thing", "Yes"]]), candidate("Remitly", [["Fee", NEEDS_CONFIRMATION], ["Speed", "Minutes"], ["Same thing", "Yes"]])],
    };
    const card = routeCard(comparison)!;
    expect(card.names).toEqual(["Wise", "Remitly"]);
    expect(card.rows.map((row) => row.label)).toEqual(["Speed", "Fee"]);
    expect(card.rows[1]!.b).toBe("Not confirmed");
    expect(card.verdict).toBe("Business accounts. They differ on speed, fee.");
    expect(card.footnote).toContain("9 December 2026");
  });
});

describe("shortening a fee for a narrow cell", () => {
  it("does not cut a percentage at its decimal point", () => {
    expect(condenseComparisonFact("Fees", "A fee from 0.57%. More detail follows.")).toBe("A fee from 0.57%");
  });
});
