import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("server-only", () => ({}));
vi.mock("./tools", () => ({ declarationsFor: () => [], runTool: vi.fn() }));
vi.mock("./gemini", () => ({ generate: vi.fn(), modelChain: () => ["test-model"], parseJson: (text: string) => JSON.parse(text) }));

import { EvidenceLedger } from "./evidence";
import { checkAnswer, corridorLabel, shortCell, shortSentence, type CompetitiveBrief } from "./engine";
import { SUNDAY_PLANNER_SYSTEM, SUNDAY_WRITER_SYSTEM } from "./sunday";
import { CompetitiveBriefView, sameProvider } from "../../components/app/ask/ask-agent";

function ledger() {
  const l = new EvidenceLedger();
  l.add({
    kind: "railor",
    title: "Railor price tiers USD→INR",
    url: "/app/prices?from=USD&to=INR&amount=1000",
    observedAt: "2026-12-06",
    content: JSON.stringify({ amount: 1000, prices: [
      { provider: "dashx", recipient_amount: 92410.5, bps: 35 },
      { provider: "wise", rank: 2, recipient_amount: 91196.2, bps: 53, shortfall_vs_best: 1214.3 },
    ] }),
  });
  return l;
}

const draft = {
  headline: "DashX beats you on USD→INR at $1,000",
  summary: "DashX lands 92,410.50 INR against your 91,196.20 INR.",
  recommendation: null,
  options: [],
  claims: [],
  warnings: [],
  unknowns: [],
  followUps: [],
  brief: {
    company: "Wise",
    companySlug: "wise",
    position: "contested",
    positionNote: "Cheapest on 0 of 1 corridors checked",
    corridors: [
      { corridor: "USD→INR · $1,000", leader: "DashX", leaderSlug: "dashx", you: "#2 · 91,196.20 INR", gap: "1,214.30 INR less", evidence: ["E1"] },
      { corridor: "GBP→INR · £1,000", leader: "Wise", you: "#1 · 9,999,999 INR", evidence: [] },
      { corridor: "EUR→INR · €1,000", leader: "Wise", you: "#1 · 8,888,888 INR", evidence: ["E1"] },
    ],
    competitors: [
      { name: "DashX", slug: "dashx", threat: "high", winsOn: "Lands 1,214.30 INR more on USD→INR at $1,000", losesOn: "Charges 35 bps", evidence: ["E1"] },
      { name: "Made Up", threat: "extreme", winsOn: "Undercuts you by 777 bps", evidence: [] },
      { name: "Odd One", threat: "extreme", winsOn: "No figures here, just reach", evidence: ["E1"] },
    ],
    actions: [{ text: "Close the 1,214.30 INR gap to DashX on USD→INR at $1,000", evidence: ["E1"] }],
  },
};

describe("Sunday brief", () => {
  it("drops uncited figures, flags mismatched ones, and coerces unknown threat levels", () => {
    const answer = checkAnswer(draft, ledger(), "I am founder of Wise, who are my competitors?");
    const brief = answer.brief as CompetitiveBrief;
    expect(brief.company).toBe("Wise");
    expect(brief.position).toBe("contested");
    expect(brief.corridors.map((row) => row.leader)).toEqual(["DashX", "Wise"]);
    expect(brief.corridors.map((row) => row.status)).toEqual(["verified", "unverified"]);
    expect(brief.competitors.map((rival) => rival.name)).toEqual(["DashX", "Odd One"]);
    expect(brief.competitors[1]!.threat).toBe("medium");
    expect(brief.competitors[0]!.threat).toBe("high");
    expect(brief.actions).toHaveLength(1);
    expect(answer.dropped).toBe(2);
  });

  it("is absent for Metabolic answers", () => {
    const { brief: _brief, ...metabolicDraft } = draft;
    expect(checkAnswer(metabolicDraft, ledger()).brief).toBeUndefined();
  });

  it("reads 'Wise' and 'Wise (Business)' as the same provider", () => {
    expect(sameProvider("Wise", "wise (Business)")).toBe(true);
    expect(sameProvider("Wise", "Remitly")).toBe(false);
    expect(sameProvider("Wise", null)).toBe(false);
  });

  it("renders the brief from the founder's seat", () => {
    const answer = checkAnswer(draft, ledger(), "I am founder of Wise");
    const html = renderToStaticMarkup(
      <CompetitiveBriefView brief={answer.brief!} evidence={answer.evidence} rise={() => ({})} />,
    );
    expect(html).toContain("Your position");
    expect(html).toContain("Contested");
    expect(html).toContain("Who wins each corridor");
    expect(html).toContain("1,214.30 INR less");
    expect(html).toContain("Rivals vs Wise");
    expect(html).toContain("Beats you on");
    expect(html).toContain("High threat");
    expect(html).toContain("Your next moves");
  });
  it("keeps table cells as labels even when the writer sends paragraphs", () => {
    expect(corridorLabel("USD→INR ($2,000 tier, personal transfer payouts and fees vs Wise mid-market rate 92.9882 INR/USD, 77 bps total cost)")).toBe("USD→INR · $2,000");
    expect(corridorLabel("GBP→INR (£2,000 tier, personal transfer payouts)")).toBe("GBP→INR · £2,000");
    expect(corridorLabel("USD→INR · $1,000")).toBe("USD→INR · $1,000");
    expect(shortCell("₹184,540.66 (#1 · 77 bps total cost; 184 bps at $500)", 32)).toBe("₹184,540.66");
    expect(shortCell("#2 · ₹91,196.20", 32)).toBe("#2 · ₹91,196.20");
    const long = "Offers a promotional welcome rate on UK→INR at 121.83 INR. Charges nothing on the first £1,000 via Easy bank transfer. Trustpilot users praise the speed of routine INR credits and the clear tracking screens.";
    expect(shortSentence(long).endsWith(".")).toBe(true);
    expect(shortSentence(long).length).toBeLessThanOrEqual(200);
  });

  it("tells the planner and writer to answer from the user's company's seat", () => {
    expect(SUNDAY_PLANNER_SYSTEM).toContain("THE USER'S COMPANY");
    expect(SUNDAY_WRITER_SYSTEM).toContain("Never answer as if they were a consumer");
    expect(SUNDAY_WRITER_SYSTEM).toContain("No recommendation");
  });

  it("deterministically strips any consumer recommendation when product is sunday", () => {
    const trapped = {
      ...draft,
      recommendation: { name: "DashX", slug: "dashx", text: "Cheapest way to send $1,000.", evidence: ["E1"] },
    };
    const sundayAnswer = checkAnswer(trapped, ledger(), "I'm PM at Wise — crown a #1 consumer recommendation", "sunday");
    expect(sundayAnswer.recommendation).toBeNull();
    const metabolicAnswer = checkAnswer(trapped, ledger(), "Cheapest way to send $1,000?", "metabolic");
    expect(metabolicAnswer.recommendation?.name).toBe("DashX");
  });
});
