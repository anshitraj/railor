import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("./tools", () => ({ declarationsFor: () => [], runTool: vi.fn() }));
vi.mock("./gemini", () => ({ generate: vi.fn(), modelChain: () => ["test-model"], parseJson: (text: string) => JSON.parse(text) }));

import { checkStatement, EvidenceLedger, evidenceNumbers, figureMatches, printedFigures } from "./evidence";
import { checkAnswer } from "./engine";

function ledger() {
  const l = new EvidenceLedger();
  l.add({ kind: "railor", title: "Railor price check", url: "/app/prices?from=USD&to=INR&amount=1700", observedAt: "2026-12-04", content: JSON.stringify({ prices: [{ provider: "skydo", recipient_amount: 147320.55, total_cost_pct: 0.5712, fee_amount: 29 }] }) });
  l.add({ kind: "community", title: "Wise held my transfer", url: "https://www.reddit.com/r/transferwiser/x", observedAt: null, content: "Wise held my transfer for 5 days for verification" });
  return l;
}

describe("printedFigures", () => {
  it("reads currency, Indian grouping, percentages and k suffixes", () => {
    expect(printedFigures("₹1,47,320 arrives, 0.57% total, $1.7k sent")).toEqual([
      { value: 147320, decimals: 0 },
      { value: 0.57, decimals: 2 },
      { value: 1700, decimals: 0 },
    ]);
  });
  it("skips years, small counts and evidence ids", () => {
    expect(printedFigures("In 2026, 3 providers (E12) took 1-2 days")).toEqual([]);
  });
});

describe("figureMatches", () => {
  it("accepts a figure rounded from the evidence, not a different one", () => {
    const numbers = evidenceNumbers("recipient_amount: 147320.55, total_cost_pct: 0.5712");
    expect(figureMatches({ value: 147320, decimals: 0 }, numbers)).toBe(true);
    expect(figureMatches({ value: 0.57, decimals: 2 }, numbers)).toBe(true);
    expect(figureMatches({ value: 152000, decimals: 0 }, numbers)).toBe(false);
  });
});

describe("checkStatement", () => {
  it("verifies figures found in the cited evidence", () => {
    expect(checkStatement("Skydo lands ₹1,47,320 at 0.57% total cost", ["E1"], ledger()).status).toBe("verified");
  });
  it("flags a figure the cited evidence does not contain", () => {
    const result = checkStatement("Skydo lands ₹1,52,000", ["E1"], ledger());
    expect(result).toMatchObject({ status: "unverified", unmatched: [152000] });
  });
  it("ignores evidence ids that do not exist", () => {
    expect(checkStatement("Skydo lands ₹1,47,320", ["E99"], ledger()).status).toBe("uncited");
  });
});

describe("checkAnswer", () => {
  it("drops uncited figures, marks unverified ones and lists only cited sources", () => {
    const answer = checkAnswer({
      headline: "Skydo lands the most: ₹1,47,320",
      summary: "Based on Railor's verified prices.",
      options: [
        { name: "Skydo", receives: "₹1,47,320", cost: "0.57%", evidence: ["E1"] },
        { name: "Made-up Bank", receives: "₹1,49,999", evidence: [] },
      ],
      claims: [{ text: "Skydo charges a $29 fee", evidence: ["E1"] }, { text: "Skydo charges a $45 fee", evidence: ["E1"] }],
      warnings: [{ text: "Users on Reddit report Wise holding transfers for 5 days", evidence: ["E2"] }],
      unknowns: ["Whether the client's bank adds a wire fee"],
      followUps: ["How fast does Skydo pay out?"],
    }, ledger());

    expect(answer.options.map((o) => [o.name, o.status])).toEqual([["Skydo", "verified"]]);
    expect(answer.dropped).toBe(1);
    expect(answer.claims.map((c) => c.status)).toEqual(["verified", "unverified"]);
    expect(answer.warnings[0]?.status).toBe("verified");
    expect(answer.summaryStatus).toBe("verified");
    expect(answer.evidence.map((e) => e.id)).toEqual(["E1", "E2"]);
    expect(answer.evidence[0]).not.toHaveProperty("content");
  });
});
