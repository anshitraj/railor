import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { publicToolQuote } from "../../../../lib/public-tool-quote";
import { priceExamples } from "../../../../lib/public-price-examples";
import TransferPrice, { generateMetadata } from "./page";
import { sitemapEntries } from "../../../sitemap";

vi.mock("../../../../lib/public-tool-quote", () => ({ publicToolQuote: vi.fn() }));
vi.mock("next/navigation", () => ({
  notFound: () => { throw Error("missing"); }, redirect: (to: string) => { throw Error("redirect " + to); },
}));
const request = (example: string, query: Record<string, string> = {}) => ({
  params: Promise.resolve({ example }), searchParams: Promise.resolve(query),
});
describe("Railor public price examples", () => {
  beforeEach(() => vi.resetAllMocks());
  it("publishes only canonical comparison links in the sitemap", () => {
    const paths = sitemapEntries().map(entry => new URL(entry.url).pathname);
    expect(paths).not.toContain("/prices/providers");
    expect(paths).toContain("/providers");
    for (const { slug } of priceExamples) expect(paths.filter(path => path === "/prices/" + slug)).toHaveLength(1);
  });
  it.each(priceExamples)("preserves the sender and recipient for $slug", async info => {
    const props = request(info.slug);
    const meta = await generateMetadata(props);
    expect(String(meta.alternates.canonical)).toContain("/prices/" + info.slug);
    const query = new URL(meta.alternates.types["text/markdown"]).searchParams;
    expect(Object.fromEntries(query)).toMatchObject({ from: "USD", to: info.to, amount: "1000",
      country: "US", destinationCountry: info.code, profile: info.profile, direction: "send" });
    const html = renderToStaticMarkup(await TransferPrice(props));
    expect(html).toContain("temporarily unavailable");
    expect(publicToolQuote).toHaveBeenCalledWith({ from: "USD", to: info.to, amount: 1000 }, info.profile);
  });
  it("renders the up-to-date fee, time, provider, eligibility and payout as primary text", async () => {
    const now = Date.now(), observedAt = new Date(now).toISOString();
    const input = { sourceCurrency: "USD", destinationCurrency: "EUR", destinationCountry: "DE", amount: 1000, includeMarket: true,
      context: { country: "US", profile: "business", purpose: "services", direction: "send" } } as const;
    vi.mocked(publicToolQuote).mockResolvedValue({ now, data: { input, generatedAt: observedAt, reference: null, unavailable: [],
      rows: [{ providerSlug: "wise", providerName: "Example Co", basis: "live_public", source: { label: "Calculator", url: "https://example.org/" },
        feeAmount: 5, feeCurrency: "USD", rate: 0.8, recipientAmount: 796, partial: false, totalCostPct: null, notes: [], delivery: null, observedAt,
        observedMethods: { payIn: "BANK_TRANSFER", payOut: "BANK_TRANSFER" }, requestedProfile: "business",
        optionScope: { from: "USD", to: "EUR", amount: 1000, profile: "business" }, costComplete: true,
        profileAssessment: { status: "unconfirmed", priceApplicable: false, reasons: [], verification: [],
          fees: "", limits: "", corridors: "", settlement: [], documents: [], purpose: "", sources: [], reviewedAt: null },
      }] } });
    const html = renderToStaticMarkup(await TransferPrice(request("usd-to-eur-business")));
    for (const value of ["Example Co", "796 EUR", "5 USD", observedAt, "Business eligibility is unconfirmed", "Excluded from rankings"]) {
      expect(html).toContain(value);
    }
  });
  it("rejects unknown pages and hands edits to the actual comparison", async () => {
    await expect(TransferPrice(request("missing"))).rejects.toThrow("missing");
    await expect(TransferPrice(request("usd-to-eur-business", { amount: "75" }))).rejects.toThrow(/redirect .*amount=75&/);
    expect(publicToolQuote).not.toHaveBeenCalled();
  });
});
