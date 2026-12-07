import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import type { AgentAnswer } from "./engine";
import { recallIntoLedger } from "./engine";
import { checkStatement, EvidenceLedger, type Evidence } from "./evidence";
import { excerptAround, extractLearnings, pickLearnings, statementHash, topicKeys, voteWeight } from "./memory";

const official: Evidence = {
  id: "E2",
  kind: "official",
  title: "Wise help: how long does verification take",
  url: "https://wise.com/help/verification",
  observedAt: "2026-12-05",
  content: `${"Intro text about accounts. ".repeat(80)}Most Wise verifications in India finish within 2 working days, and the limit for a single USD transfer is 1,000,000 USD. ${"Footer text. ".repeat(80)}`,
};
const reddit: Evidence = { id: "E3", kind: "community", title: "r/IndiaInvestments", url: "https://reddit.com/r/x", observedAt: null, content: "Someone said Wise took 9 days for them, which was annoying." };
const railor: Evidence = { id: "E1", kind: "railor", title: "Railor prices", url: "/app/prices", observedAt: "2026-12-07", content: "Wise pays 83,120.40 INR for 1,000 USD" };

const answer = (claims: AgentAnswer["claims"], warnings: AgentAnswer["warnings"] = []): AgentAnswer => ({
  headline: "h", summary: "s", summaryStatus: "verified", recommendation: null, options: [], claims, warnings,
  unknowns: [], followUps: [], evidence: [], dropped: 0,
});

describe("agent memory", () => {
  it("keeps only verified statements that cite an official page or the news", () => {
    const drafts = extractLearnings(
      answer(
        [
          { text: "Wise verifications in India finish within 2 working days for most users.", evidence: ["E2"], status: "verified" },
          { text: "A Reddit user said Wise took 9 days to verify their account.", evidence: ["E3"], status: "verified" },
          { text: "Wise pays 83,120.40 INR for 1,000 USD today on Railor's live check.", evidence: ["E1"], status: "verified" },
          { text: "Wise caps a single USD transfer at 2,000,000 USD per day for everyone.", evidence: ["E2"], status: "unverified" },
        ],
        [{ text: "The single USD transfer limit at Wise is 1,000,000 USD per transfer.", evidence: ["E2"], status: "verified" }],
      ),
      [official, reddit, railor],
      new Date("2026-12-07T00:00:00Z"),
    );
    expect(drafts.map((d) => d.statement)).toEqual([
      "Wise verifications in India finish within 2 working days for most users.",
      "The single USD transfer limit at Wise is 1,000,000 USD per transfer.",
    ]);
    expect(drafts[0]!.sourceKind).toBe("official");
    expect(drafts[0]!.expiresAt.toISOString().slice(0, 10)).toBe("2027-04-06");
    expect(drafts[0]!.keys).toContain("wise");
    expect(drafts[0]!.keys).toContain("verifications");
    expect(drafts[1]!.excerpt).toContain("1,000,000 USD");
    expect(drafts[1]!.excerpt.length).toBeLessThanOrEqual(1_400);
  });

  it("re-checks recalled figures against the original source text, never the remembered sentence", () => {
    const ledger = new EvidenceLedger();
    const report = recallIntoLedger(
      [{ id: "l1", statement: "Wise caps a single USD transfer at 1,000,000 USD.", sourceKind: "official", sourceTitle: official.title, sourceUrl: official.url, sourceObservedAt: "2026-12-05", excerpt: excerptAround(official.content, "1,000,000 USD limit") }],
      ledger,
    );
    expect(report?.findings).toHaveLength(1);
    const id = report!.findings[0]!.evidence[0]!;
    expect(ledger.get(id)?.content).not.toContain("Wise caps");
    expect(checkStatement("The limit is 1,000,000 USD per transfer.", [id], ledger).status).toBe("verified");
    expect(checkStatement("The limit is 5,000,000 USD per transfer.", [id], ledger).status).toBe("unverified");
  });

  it("recalls learnings that share topic words with the question, most confirmed first", () => {
    const rows = [
      { id: "a", keys: ["wise", "verification", "india"], confirmations: 1 },
      { id: "b", keys: ["wise", "verification", "india", "kyc"], confirmations: 4 },
      { id: "c", keys: ["remitly", "mexico"], confirmations: 9 },
      { id: "d", keys: ["wise"], confirmations: 9 },
    ];
    expect(pickLearnings("How long does Wise KYC verification take in India?", rows).map((r) => r.id)).toEqual(["b", "a"]);
    expect(topicKeys("Send $1,700 USD→INR with Skydo e-FIRA")).toEqual(["usd", "inr", "skydo", "e-fira"]);
    expect(statementHash("Wise  pays more.")).toBe(statementHash("wise pays more"));
    expect(voteWeight("up") - voteWeight("down")).toBe(2);
  });
});
