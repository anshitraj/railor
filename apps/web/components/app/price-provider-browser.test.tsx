import { describe, expect, it } from "vitest";
import { renderToReadableStream } from "react-dom/server.browser";
import type { PriceCheckResult, PriceRow } from "@railor/core";
import { wireQuotes } from "../../lib/bank-tt";
import { withConverterDelivery } from "../../lib/converter-delivery";
import { providerFacts } from "../../lib/provider-facts";
import { publishedDelivery } from "../../lib/converter-result";
import { PriceProviderBrowser } from "./price-provider-browser";

const initial = { from: "USD", to: "INR", amount: 1000, market: true, context: {
  profile: "personal", country: "US", direction: "send", purpose: "personal",
} } as const;
const row: PriceRow = {
  providerName: "Synthetic", providerSlug: "wise", basis: "live_public", partial: false, delivery: "Today",
  feeAmount: 4, feeCurrency: "USD", recipientAmount: 84000, rate: 84, totalCostPct: null,
  observedAt: new Date().toISOString(), notes: [], source: { label: "Example" },
};
const result: PriceCheckResult = {
  input: { amount: 1000, sourceCurrency: "USD", destinationCurrency: "INR", includeMarket: true, context: initial.context },
  generatedAt: row.observedAt, rows: [row], reference: null, unavailable: [],
};

async function render(final: PriceCheckResult, wires: ReturnType<typeof wireQuotes> = []) {
  const stream = await renderToReadableStream(<div><PriceProviderBrowser {...initial} profile={initial.context.profile} direction={initial.context.direction}
    opening={{ complete: Promise.resolve({ result: final }), initial }}
    rows={[]} best={null} selected={null} loading refreshing={false} flashes={{}}
    onSelect={() => {}} checked={null} rateAlerts={<button>Get rate alerts</button>}
    webEvidence={null} connection={null}
    wires={{ enabled: !!wires.length, loading: false, unavailable: false, rows: wires, retry: () => {} }}
  /></div>);
  return new Response(stream).text();
}

describe("server-rendered provider ranking", () => {
  it("keeps the selected provider and payout in the main content for text readers", async () => {
    const html = await render(result);
    const main = html.replace(/<(aside|header|nav|footer|script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, "");
    const selected = main.split('id="price-selected-provider"').at(-1);
    expect(selected).toContain('data-provider="wise"');
    expect(selected?.replace(/<[^>]+>/g, "")).toMatch(/Synthetic[\s\S]*84,000(?:\.00)?\s*INR/);
    expect(selected).toContain(row.observedAt);
  });

  it("links a published charge to Compare without putting a missing payout in the ranking", async () => {
    const tariff: PriceRow = { ...row, providerSlug: "example-bank", providerName: "Example Bank", basis: "published",
      partial: true, costComplete: false, side: "payer", feeAmount: 6, rate: null, recipientAmount: null,
      source: { label: "Bank fees", url: "https://example.invalid/fees" }, feeBreakdown: "Synthetic fee including tax",
      publishedFeeOnly: true, delivery: null };
    const current = { ...result, input: { ...result.input, destinationCountry: "IN" }, rows: [row, tariff] };
    const html = await render(current);
    expect(html).toContain("Published transfer fees");
    expect(html).toContain("Synthetic fee including tax");
    expect(html).toContain("providers=example-bank%2Cwise");
    expect(html.match(/<ol[^>]*id="price-provider-list"[\s\S]*?<\/ol>/)?.[0]).not.toContain("Example Bank");
    const timed = await render({ ...current, rows: [row, { ...tariff, delivery: "2-7 business days" }] });
    expect(timed).toContain("2–7 business days");
    const margin = await render({ ...current, rows: [row, { ...tariff,
      feeItems: [{ label: "Embedded", amount: 6, includedInRate: true }] }] });
    expect(margin).toContain("FX margin");
    expect(margin).toContain("Compare margin");
    const conversion = await render({ ...current, rows: [row, { ...tariff, publishedFeeKind: "conversion" }] });
    expect(conversion.replaceAll("<!-- -->", "")).toContain("Example Bank · FX fee");
    expect(conversion).not.toContain("FX margin");
    const unofficial = { ...tariff, publishedFeeOnly: undefined };
    expect(await render({ ...current, rows: [row, unofficial] })).not.toContain("Synthetic fee including tax");
    expect(await render({ ...current, rows: [row, { ...tariff, senderCountry: "GB" }] })).not.toContain("Synthetic fee including tax");
  });

  it("offers the three mobile sorts and a labeled filter", async () => {
    const html = await render(result);
    const sort = html.match(/<label[^>]*>Sort[\s\S]*?<\/label>/)?.[0];
    expect(sort?.match(/<option[^>]*>[^<]+/g)?.map(option => option.split(">")[1]))
      .toEqual(["Highest payout", "Fastest", "Lowest fee"]);
    expect(html).toContain(">Filter</span>");
    expect(html).toContain('aria-label="Filter price source"');
  });

  it("shows the completed comparison before hydration, excluding expired providers", async () => {
    const html = await render({ ...result, rows: [
      { ...row, providerName: "Expired", providerSlug: "expired", recipientAmount: 99000, expiresAt: new Date(0).toISOString() }, row,
    ] });
    expect(html).toContain('data-ranking-ready="true"');
    expect(html).toContain("84,000.00");
    expect(html).toContain("Get rate alerts");
    expect(html).toContain("Delivery time");
    expect(html).not.toContain("Est. by ");
    expect(html.match(/Report error/g)).toHaveLength(1);
    expect(html).not.toContain("Report discrepancy");
    expect(html).not.toContain("99,000.00");
  });
  it("shows a public price and eligibility warning together, with offers and unavailable prices separate", async () => {
    const complete = { ...row, costComplete: true, profileAssessment: {
      status: "unconfirmed", priceApplicable: true, reasons: [], verification: [], settlement: [], documents: [],
      sources: [], fees: "", limits: "", corridors: "", purpose: "", reviewedAt: null,
    }} as PriceRow;
    const html = await render({ ...result, rows: [
      { ...row, providerSlug: "remitly", providerName: "Discount", recipientAmount: 86000, reportedDiscount: true },
      { ...row, providerSlug: "xoom", providerName: "Expired", recipientAmount: 89000, expiresAt: new Date(0).toISOString() },
      { ...row, providerSlug: "world-remit", providerName: "Second", recipientAmount: 82000 },
      complete,
    ] });
    const list = html.split('id="price-provider-list"').at(-1)!.split("</ol>")[0]!;
    expect(list.indexOf("Synthetic")).toBeLessThan(list.indexOf("Second"));
    expect(list.indexOf("Second")).toBeLessThan(list.indexOf("Discount"));
    expect(list).toContain("Highest quote");
    expect(list).not.toContain("Expired");
    expect(html).toContain("Price out of date");
    expect(html).toContain("Confirm account eligibility and the final payout");
    expect(html).toContain("Public quote");
    expect(html).toContain("Quoted payout");
    expect(html).not.toContain("Market reference");
  });
  it("keeps the list compact and shows source and time for the selected price", async () => {
    const html = await render({ ...result, rows: [
      { ...row, basis: "published", source: { label: "Leading source" } },
      { ...row, basis: "published", providerSlug: "second", providerName: "Second",
        recipientAmount: 83000, source: { label: "Other source" } },
    ] });
    const list = html.split('id="price-provider-list"').at(-1)!.split("</ol>")[0]!;
    const text = list.replace(/<[^>]+>/g, "");
    expect(text).not.toContain("Leading source · ");
    const details = html.split('id="price-selected-provider"').at(-1)!.replace(/<[^>]+>/g, "");
    expect(details).toContain("Leading source · Fee schedule from");
    expect(text).not.toContain("Other source · ");
    expect(html).not.toContain("References can exclude fees");
  });

  it("preserves exact quote fields and the published delivery fallback without mutating the check", async () => {
    const original = { ...row, providerSlug: "wise", delivery: null };
    const priced = withConverterDelivery({ ...result, rows: [original] });
    const expected = providerFacts(original.providerSlug, initial)!.delivery!;
    expect(publishedDelivery(priced.rows[0])).toEqual({ label: expected.label, detail: expected.detail });
    expect(priced.rows[0]).toMatchObject(original);
    expect(original).not.toHaveProperty("publishedDelivery");
    const html = await render(priced);
    expect(html).toContain(expected.label);
    const explicit = withConverterDelivery({ ...result, rows: [{ ...original, delivery: "Same hour" }] });
    expect(await render(explicit)).toContain("Same hour");
  });

  it("shows percentage fees and delivery bounds for a complete quote", async () => {
    const html = await render({ ...result, reference: { rate: 84, observedAt: row.observedAt, source: "Example" },
      rows: [{ ...row, recipientAmount: 83916, delivery: "Same day to 1–3 business days" }] });
    const panel = html.split('id="price-selected-provider"').at(-1)!.replace(/<!--.*?-->/g, "");
    expect(panel).toContain("Total cost");
    expect(panel).toContain("₹84.00 (0.10%)");
    expect(panel).toContain("Up to 3 business days");
    expect(panel).not.toContain("Go to Synthetic");
  });

  it("does not label an incomplete quote or a better-than-market payout as fees", async () => {
    for (const quote of [{ ...row, recipientAmount: 84010 }, { ...row, basis: "published" as const, partial: true, recipientAmount: 83916 }]) {
      const html = await render({ ...result, reference: { rate: 84, observedAt: row.observedAt, source: "Example" }, rows: [quote] });
      expect(html).toContain(quote.partial ? "Select a provider" : "Payout vs mid-market");
      if (quote.partial) expect(html).not.toContain(">Highest quote</span>");
      expect(html).not.toContain("Total cost");
    }
  });

  it("keeps a single route alert available with a SWIFT bank or no priced provider", async () => {
    const latest = { date: "2026-01-01", rate: 84, time: null };
    const wires = wireQuotes([{ slug: "sample", name: "Sample", latest, history: [latest], fee: 0, feeSource: null, checked: null }], 1000, {}, latest.date);
    for (const banks of [wires, []]) {
      const html = await render({ ...result, rows: [] }, banks);
      expect(html).toContain(banks.length ? "Incoming SWIFT wire" : "Select a provider");
      expect(html.match(/Get rate alerts/g)).toHaveLength(1);
    }
  });

  it("shows only a bank rate when fees and history are missing", async () => {
    const latest = { date: "2026-01-01", rate: 81.75, time: null };
    const wires = wireQuotes([{ slug: "test-bank", name: "Test Bank", latest, history: [], fee: null,
      feeSource: null, checked: null }], 1000, {}, latest.date);
    const html = await render({ ...result, rows: [] }, wires);
    expect(html).toContain("Exchange rate only");
    expect(html).not.toContain("81,750");
    expect(html).not.toContain("Enter fee");
    expect(html).not.toContain("Estimated bank credit");
    expect(html).not.toContain("Transfer limits");
  });

  it("does not publish a different amount", async () => {
    const html = await render({ ...result, input: { ...result.input, amount: 1300 } });
    expect(html).not.toContain("data-ranking-ready");
    expect(html).not.toContain("84,000.00");
  });
});
