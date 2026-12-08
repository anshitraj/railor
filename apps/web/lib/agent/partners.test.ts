import { describe, expect, it, vi } from "vitest";
import { checkAnswer } from "./engine";
import { EvidenceLedger } from "./evidence";
import { findPartners, isPartnerQuestion, PARTNERS } from "./partners";

vi.mock("server-only", () => ({}));
vi.mock("./tools", () => ({ declarationsFor: () => [], runTool: vi.fn() }));

describe("checked partner list", () => {
  it("gives every record a source page, a check date and a company contact", () => {
    for (const partner of PARTNERS) {
      expect(partner.sources.length, partner.name).toBeGreaterThan(0);
      expect(partner.sources.every((url) => url.startsWith("https://")), partner.name).toBe(true);
      expect(partner.checkedOn, partner.name).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(partner.contact.trim().length, partner.name).toBeGreaterThan(0);
    }
  });

  it("never carries a person's email address", () => {
    const shared = new Set(["contact", "support", "sales", "partners", "partnerships", "hello", "info"]);
    const emails = JSON.stringify(PARTNERS).match(/[\w.+-]+@[\w-]+\.[\w.]+/g) ?? [];
    for (const email of emails) expect(shared.has(email.split("@")[0]!.toLowerCase()), email).toBe(true);
  });

  it("lists companies on the regulator's register first", () => {
    const { partners } = findPartners({ currency: "cdf", service: "payout" });
    expect(partners.length).toBeGreaterThanOrEqual(8);
    const registered = partners.map((p) => p.registered);
    expect(registered).toEqual([...registered].sort((a, b) => Number(b) - Number(a)));
    expect(partners.every((p) => p.services.includes("payout"))).toBe(true);
  });

  it("says when a market has not been checked", () => {
    const result = findPartners({ country: "IL" });
    expect(result.country).toBeNull();
    expect(result.partners).toEqual([]);
    expect(result.checkedMarkets).toContain("CD");
  });

  it.each([
    "Hey guys anyone know a way to transact CDF via API? We need partners that can help us collect and make payouts via API",
    "Anyone do on/off ramping in Israel?",
    "Who can collect and pay out Congolese francs (CDF) by API?",
    "Which off-ramp providers cover Nigeria?",
  ])("reads %s as a partner question", (question) => {
    expect(isPartnerQuestion(question)).toBe(true);
  });

  it.each([
    "Who is the price leader on USD→INR at $1,000 and $10,000 right now, and by how many bps?",
    "Which providers changed fees or FX margins on USD→INR over the last 90 days?",
    "Compare Skydo, DashX and Wise for Indian freelancers receiving USD — price, speed, KYC and complaints.",
    "Which rivals announced partnerships this quarter?",
  ])("keeps %s as a competitive question", (question) => {
    expect(isPartnerQuestion(question)).toBe(false);
  });

  it("shows companies without a price ranking or a position of your own", () => {
    const ledger = new EvidenceLedger();
    const source = ledger.add({ kind: "official", title: "Monerails", url: "https://monerails.com", observedAt: "2026-12-08", content: "collections 5%, payouts 4%" });
    const options = Array.from({ length: 11 }, (_, i) => ({ name: `Company ${i}`, note: "Not on the register", evidence: [source.id] }));
    const answer = checkAnswer(
      { headline: "Companies found", summary: "Ask for licences.", options, brief: { company: "Us", position: "behind", corridors: [], competitors: [], actions: [] } },
      ledger,
      "Who can collect and pay out CDF by API?",
      "sunday",
    );
    expect(answer.partnerList).toBe(true);
    expect(answer.options).toHaveLength(11);
    expect(answer.brief?.company).toBeNull();
    expect(answer.brief?.position).toBeNull();
  });
});
