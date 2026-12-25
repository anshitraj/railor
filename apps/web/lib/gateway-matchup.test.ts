import { describe, expect, it } from "vitest";
import { GATEWAY_COMPANIES, gatewayCompany, gatewayMatchup, matchupPath, parseMatchup, POPULAR_MATCHUPS } from "./gateway-matchup";
import { icoToPng } from "./brand-logo";
import { GATEWAY_KYC } from "./gateway-kyc";
import { GATEWAYS } from "./gateways";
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
  it("uses the same workspace amount for the headline, card and method rows", () => {
    const result = gatewayMatchup(gatewayCompany("razorpay")!, gatewayCompany("cashfree")!, 1000);
    expect(result.example).toMatchObject({ amount: "INR 1,000", fees: ["INR 23.60", "INR 23.01"], gap: "INR 0.59" });
    expect(result.sections[0]!.rows[0]!.label).toContain("INR 1,000");
    expect(result.sections[0]!.rows[0]!.b).toContain("INR 23.01");
    expect(gatewayMatchup(gatewayCompany("cashfree")!, gatewayCompany("paystrax")!, 1000).example).toBeUndefined();
  });

  it("says when two gateways share no market, and still shows both", () => {
    const matchup = pair("cashfree", "paystrax");
    expect(matchup.verdict).toBe("No market in common: Cashfree is listed for India; Paystrax for the UK.");
    expect(matchup.sections.map((section) => section.title)).toEqual(["India", "UK"]);
    expect(matchup.card[1]).toMatchObject({ a: "UPI: 1.95% + 18% GST", b: "Quoted per business" });
    expect(matchup.sections.flatMap((section) => section.rows).some((row) => row.better)).toBe(false);
  });

  it("states the money difference when the fees are like for like", () => {
    const matchup = pair("razorpay", "cashfree");
    expect(matchup.verdict).toBe("India, UPI: Cashfree costs INR 1.18 less than Razorpay on INR 2,000.");
    expect(matchup.sections[0]!.rows[0]).toMatchObject({ better: "b" });
    expect(matchup.example).toEqual({ where: "India, UPI", amount: "INR 2,000", fees: ["INR 47.20", "INR 46.02"], settlement: ["2 working days", "1 to 2 working days"], winner: 1, gap: "INR 1.18" });
    expect(pair("cashfree", "razorpay").example?.winner).toBe(0);
    expect(pair("cashfree", "paystrax").example).toBeUndefined();
  });

  it("shows conditional international card fees alongside published charges without selecting a winner", () => {
    const match = pair("payglocal", "phonepe");
    const rows = match.sections.find(s => s.market === "IN")!.rows;
    const foreign = rows.find(r => r.label.startsWith("Foreign card"))!;
    expect(foreign.a).toContain("2.75%");
    expect(foreign.b).toContain("3–4% + GST");
    expect(foreign.better).toBeUndefined();
    expect(rows.find(r => r.label === "Money arrives")!.a).toContain("Within 24 hrs");
    const restricted = pair("instamojo", "easebuzz").sections[0]!.rows.find(r => r.label.startsWith("Foreign card"))!;
    expect(restricted.a).toContain("INR only");
    expect(restricted.b).toContain("Custom fee");
    expect(restricted.better).toBeUndefined();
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

describe("sign-up details on the card", () => {
  it("is four plain rows: countries, fee, settlement and sign-up documents", () => {
    const matchup = pair("razorpay", "cashfree");
    expect(matchup.card.map((row) => row.label)).toEqual(["Countries", "Fee, UPI", "Money arrives", "Sign-up documents"]);
    expect(matchup.card[0]!.chips).toEqual([["🇮🇳 INR"], ["🇮🇳 INR"]]);
    expect(matchup.card[1]).toMatchObject({ a: "2% + 18% GST", b: "1.95% + 18% GST" });
    expect(matchup.card[2]).toMatchObject({ a: "2 working days", b: "1 to 2 working days" });
    expect(matchup.card[3]!.chips![0]).toEqual(["PAN", "GST", "Signatory ID", "Bank proof"]);
    expect(matchup.card.some((row) => /trading|prop/i.test(row.label))).toBe(false);
    expect(matchup.brands.map((brand) => brand.slug)).toEqual(["razorpay", "cashfree"]);
  });

  it("shows a flag and currency for every country, and each side's own method when they share none", () => {
    const matchup = pair("dodo-payments", "flutterwave");
    expect(matchup.card[0]!.chips).toEqual([["🇮🇳 INR", "🌍 USD"], ["🇳🇬 NGN", "🇰🇪 KES", "🇬🇭 GHS", "🇿🇦 ZAR"]]);
    expect(matchup.card[1]).toMatchObject({ label: "Fee", a: "UPI: 4% + other fees", b: "Local card: 2% + 7.5% VAT" });
  });

  it("compares the same method when both publish it, and says so when a gateway quotes per business", () => {
    expect(pair("payu", "phonepe").card[1]).toMatchObject({ label: "Fee, Local card", a: "2% + 18% GST", b: "1.99% + 18% GST" });
    expect(pair("cashfree", "paystrax").card[1]).toMatchObject({ a: "UPI: 1.95% + 18% GST", b: "Quoted per business" });
    expect(pair("stripe", "paystrax").card[1]!.a).toBe("UK card: 1.5% + GBP 0.20");
  });

  it("says so when a gateway's sign-up page was not read", () => {
    const row = pair("stripe", "easebuzz").card[3]!;
    expect(row.chips![1]).toEqual([]);
    expect(row.b).toBe("Not checked yet");
  });

  it("only has sign-up details for gateways that exist, each with a source", () => {
    const ids = new Set(GATEWAYS.map((gateway) => gateway.id));
    for (const [id, kyc] of Object.entries(GATEWAY_KYC)) {
      expect(ids.has(id), id).toBe(true);
      expect(kyc.documents.length).toBeGreaterThan(0);
      expect(kyc.chips.length).toBeGreaterThan(0);
      expect(kyc.chips.every((chip) => chip.length <= 26)).toBe(true);
      expect(kyc.url).toMatch(/^https:\/\//);
    }
  });
});

describe("a website's .ico as a card logo", () => {
  const ico = (image: Buffer, size: number) => {
    const head = Buffer.alloc(22);
    head.writeUInt16LE(1, 2);
    head.writeUInt16LE(1, 4);
    head[6] = size;
    head[7] = size;
    head.writeUInt32LE(image.length, 14);
    head.writeUInt32LE(22, 18);
    return Buffer.concat([head, image]);
  };

  it("turns a 32-bit bitmap icon into a PNG", () => {
    const dib = Buffer.alloc(40 + 2 * 2 * 4);
    dib.writeUInt32LE(40, 0);
    dib.writeInt32LE(2, 4);
    dib.writeInt32LE(4, 8);
    dib.writeUInt16LE(1, 12);
    dib.writeUInt16LE(32, 14);
    const png = icoToPng(ico(dib, 2))!;
    expect(png.readUInt32BE(0)).toBe(0x89504e47);
    expect(png.readUInt32BE(16)).toBe(2);
    expect(png.readUInt32BE(20)).toBe(2);
  });

  it("passes a PNG inside an .ico through, and refuses what it cannot read", () => {
    const png = Buffer.from("89504e470d0a1a0a0000000d4948445200000001000000010806000000", "hex");
    expect(icoToPng(ico(png, 1))?.equals(png)).toBe(true);
    expect(icoToPng(Buffer.from("not an icon at all, just text"))).toBeNull();
    expect(icoToPng(ico(Buffer.alloc(40 + 4), 1))).toBeNull();
  });
});
