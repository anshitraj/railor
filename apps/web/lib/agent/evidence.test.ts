import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("./tools", () => ({ declarationsFor: () => [], runTool: vi.fn() }));
vi.mock("./gemini", () => ({ generate: vi.fn(), modelChain: () => ["test-model"], parseJson: (text: string) => JSON.parse(text) }));

import { checkStatement, EvidenceLedger, evidenceNumbers, figureMatches, printedFigures } from "./evidence";
import { BUDGETS, checkAnswer, findingsBrief, type WorkerReport } from "./engine";

describe("findingsBrief", () => {
  it("gives the writer only cited sources and each worker's strongest findings", () => {
    const l = new EvidenceLedger();
    for (let i = 0; i < 90; i += 1) l.add({ kind: "web", title: `Page ${i}`, url: `https://example.com/${i}`, observedAt: null, content: `fee ${i}` });
    const findings = Array.from({ length: 30 }, (_, i) => ({ statement: `Finding ${i}`, evidence: [`E${i + 1}`], confidence: i === 29 ? "high" : "low" }));
    const report: WorkerReport = { task: { id: "T1", agent: "web", goal: "Find fees" }, summary: "Done", findings, gaps: [], failed: false };
    const brief = findingsBrief([report], l);
    expect(brief.match(/^- Finding/gm)).toHaveLength(14);
    expect(brief).toContain("- Finding 29 [E30] (high)");
    expect(brief).not.toContain("Page 60");
    expect(brief).not.toContain("<https://example.com/89>");
  });

  it("deep and ultron runs scale up budgets while fitting inside the route's 300 s", () => {
    expect(BUDGETS.deep.totalMs).toBeLessThan(300_000);
    expect(BUDGETS.ultron.totalMs).toBeLessThan(300_000);
    expect(BUDGETS.ultronPro.totalMs).toBeLessThan(300_000);
    expect(BUDGETS.fast.totalMs).toBeLessThan(BUDGETS.deep.totalMs);
    expect(BUDGETS.deep.toolCalls).toBeLessThan(BUDGETS.ultron.toolCalls);
    expect(BUDGETS.ultron.toolCalls).toBeLessThanOrEqual(BUDGETS.ultronPro.toolCalls);
    expect(BUDGETS.deep.steps).toBeLessThan(BUDGETS.ultron.steps);
    expect(BUDGETS.ultron.steps).toBeLessThanOrEqual(BUDGETS.ultronPro.steps);
  });

  it("ultron findingsBrief passes deeper findings to the writer", () => {
    const l = new EvidenceLedger();
    for (let i = 0; i < 30; i += 1) l.add({ kind: "web", title: `Page ${i}`, url: `https://example.com/${i}`, observedAt: null, content: `fee ${i}` });
    const findings = Array.from({ length: 25 }, (_, i) => ({ statement: `Finding ${i}`, evidence: [`E${i + 1}`], confidence: "high" }));
    const report: WorkerReport = { task: { id: "T1", agent: "web", goal: "Find fees" }, summary: "Done", findings, gaps: [], failed: false };
    const ultronBrief = findingsBrief([report], l, { ultron: true });
    expect(ultronBrief.match(/^- Finding/gm)).toHaveLength(20);
  });
});

function ledger() {
  const l = new EvidenceLedger();
  l.add({ kind: "railor", title: "Railor price check", url: "/app/prices?from=USD&to=INR&amount=1700", observedAt: "2026-12-04", content: JSON.stringify({ prices: [{ provider: "skydo", recipient_amount: 147320.55, total_cost_pct: 0.5712, fee_amount: 29 }] }) });
  l.add({ kind: "community", title: "Wise held my transfer", url: "https://www.reddit.com/r/transferwiser/x", observedAt: null, content: "Wise held my transfer for 5 days for verification" });
  return l;
}

describe("printedFigures", () => {
  it("reads currency, Indian grouping, percentages, bps, lakh/crore, and k suffixes", () => {
    expect(printedFigures("₹1,47,320 arrives, 0.57% total, $1.7k sent")).toEqual([
      { value: 147320, decimals: 0 },
      { value: 0.57, decimals: 2, unit: "pct" },
      { value: 1700, decimals: 0 },
    ]);
    expect(printedFigures("Above ₹10 lakh threshold (₹10L) or ₹1.5 crore cap at 35 bps")).toEqual([
      { value: 1_000_000, decimals: 0 },
      { value: 1_000_000, decimals: 0 },
      { value: 15_000_000, decimals: 0 },
      { value: 35, decimals: 0, unit: "bps" },
    ]);
  });
  it("skips years, small counts, legal section/form numbers, calendar dates, ISO dates, fiscal ranges, and evidence ids", () => {
    expect(printedFigures("In FY 2026-27 on April 15 (December 8-9) and 2026-10-15 through 2026-11-27, 3 providers (E12) under Section 80E, IRC §4475, and Form 15CA took 1-2 days")).toEqual([]);
    expect(printedFigures("On 2026-10-15, fees moved to €0.10–€2.90 and 120,654 INR on 2026-11-25")).toEqual([
      { value: 0.1, decimals: 2 },
      { value: 2.9, decimals: 2 },
      { value: 120654, decimals: 0 },
    ]);
  });
});

describe("figureMatches", () => {
  it("accepts a figure rounded from the evidence, bps<->%, and Indian lakh/crore<->raw conversions", () => {
    const numbers = evidenceNumbers("recipient_amount: 147320.55, total_cost_pct: 0.5712, threshold: ₹10 lakh, cap: $1 million");
    expect(figureMatches({ value: 147320, decimals: 0 }, numbers)).toBe(true);
    expect(figureMatches({ value: 0.57, decimals: 2, unit: "pct" }, numbers)).toBe(true);
    expect(figureMatches({ value: 57, decimals: 0, unit: "bps" }, numbers)).toBe(true);
    expect(figureMatches({ value: 1_000_000, decimals: 0 }, numbers)).toBe(true);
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
  it("allows echoing the user's own question figures when valid evidence is cited, but still rejects fabricated figures", () => {
    const l = new EvidenceLedger();
    l.add({ kind: "official", title: "IRS FBAR", url: "https://irs.gov/fbar", observedAt: null, content: "FBAR threshold is $10,000 aggregate across foreign accounts." });
    const qNums = evidenceNumbers("Sending $15,000 to India");
    expect(checkStatement("Your $15,000 balance exceeds the $10,000 FBAR threshold due April 15", ["E1"], l, qNums).status).toBe("verified");
    expect(checkStatement("Your $15,000 balance exceeds the $25,000 FBAR threshold", ["E1"], l, qNums).status).toBe("unverified");
    expect(checkStatement("Your $15,000 balance", [], l, qNums).status).toBe("uncited");
  });
  it("never collides distinct Railor tool datasets sharing a deep-link URL, while still deduplicating external web URLs", () => {
    const l = new EvidenceLedger();
    const hist = l.add({ kind: "railor", title: "Railor price history: 500 USD→MXN, 90 days", url: "/app/prices?from=USD&to=MXN&amount=500", observedAt: "2026-12-06", content: "long history ".repeat(200) + " 19937.00" });
    const tiers = l.add({ kind: "railor", title: "Railor multi-tier check: 500/2000 USD → MXN", url: "/app/prices?from=USD&to=MXN&amount=500", observedAt: "2026-12-06", content: JSON.stringify({ xoom: 10025.95, wise: 9695.85 }) });
    expect(hist.id).not.toBe(tiers.id);
    expect(checkStatement("Xoom delivers 10,025.95 MXN", [tiers.id], l).status).toBe("verified");

    const web1 = l.add({ kind: "web", title: "Wise pricing snippet", url: "https://wise.com/us/pricing", observedAt: null, content: "0.23%" });
    const web2 = l.add({ kind: "web", title: "Wise pricing full", url: "https://wise.com/us/pricing", observedAt: null, content: "Full page: fees from 0.23% up to 1.13%" });
    expect(web1.id).toBe(web2.id);
    expect(checkStatement("Fees up to 1.13%", [web1.id], l).status).toBe("verified");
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

  it("verifies structured fee, fxRate, taxNote and slug fields on options", () => {
    const l = new EvidenceLedger();
    l.add({
      kind: "railor",
      title: "DashX quote",
      url: "/app/prices?from=USD&to=INR&amount=1700",
      observedAt: "2026-12-04",
      content: "DashX delivers 157,618.65 INR with a $5.95 USD (0.35%) fee, 0% FX margin, no GST, free eFIRA within 24h.",
    });

    const verified = checkAnswer({
      headline: "DashX lands 157,618.65 INR",
      summary: "DashX has the lowest fee.",
      recommendation: { name: "DashX", slug: "dashx", text: "Highest payout at 157,618.65 INR.", evidence: ["E1"] },
      options: [
        {
          name: "DashX",
          slug: "dashx",
          receives: "157,618.65 INR",
          fee: "$5.95 USD (0.35%)",
          fxRate: "0% FX margin",
          taxNote: "No GST · Free eFIRA",
          cost: "$5.95 USD (0.35%)",
          speed: "Within 24h",
          note: "Free eFIRA on every fiat receipt.",
          evidence: ["E1"],
        },
        {
          name: "DashX Wrong Fee",
          slug: "dashx",
          receives: "157,618.65 INR",
          fee: "$99.00 USD",
          evidence: ["E1"],
        },
      ],
      claims: [],
      warnings: [],
      unknowns: [],
      followUps: [],
    }, l);

    expect(verified.recommendation?.slug).toBe("dashx");
    expect(verified.options[0]).toMatchObject({
      slug: "dashx",
      fee: "$5.95 USD (0.35%)",
      fxRate: "0% FX margin",
      taxNote: "No GST · Free eFIRA",
      status: "verified",
    });
    expect(verified.options[1]?.status).toBe("unverified");
  });
});
