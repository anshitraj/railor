import { test } from "vitest";
import assert from "node:assert/strict";
import { skydoInvoicePrice, skydoInvoiceEvidence } from "../public-pricing/skydo-invoice.js";
import { comparePrices, type PriceCheckInput } from "../pricing.js";

const now = new Date("2026-12-26T00:00:00Z");
const fx = { rate: 75, usdRate: 1, observedAt: now.toISOString(), source: "https://www.skydo.com/api/fxratelist" };
function invoice(sourceCurrency = "USD", country = "US", amount = 1000): PriceCheckInput {
  return { sourceCurrency, destinationCurrency: "INR", destinationCountry: "IN", amount,
    context: { country, direction: "send", purpose: "services", profile: "business", paymentMethod: "local_bank" } };
}

for (const [from, country, amount, cross, expectedFee] of [
  ["USD", "US", 2000, 1, 22.42], ["USD", "US", 10000, 1, 34.22],
  ["GBP", "GB", 10000, 1.25, 35.4], ["EUR", "DE", 1000, 1.1, 22.42 / 1.1],
  ["CAD", "CA", 10000, .75, 34.22 / .75], ["SGD", "SG", 1000, .75, 22.42 / .75],
  ["AUD", "AU", 1000, .66, 22.42 / .66],
] as const) test(from + " " + amount + " uses the local fee tier and only taxes the fee", () => {
  const input = invoice(from, country, amount);
  const row = skydoInvoicePrice(input, { ...fx, usdRate: cross }, 75, amount * cross, now);
  assert.ok(row?.feeAmount && Math.abs(row.feeAmount - expectedFee) < 1e-8);
  assert.equal(row.recipientAmount, Math.round((amount - expectedFee) * 7500) / 100);
  assert.equal(row.basis, "published");
  assert.ok(skydoInvoiceEvidence(input, row, amount * cross)?.bankFunding?.url);
  assert.equal(skydoInvoiceEvidence(input, { ...row, feeAmount: 0 }, amount * cross), null);
});

test("only ranks a published local invoice with a fresh rate and no additional sender-side charge", async () => {
  const fetcher: typeof fetch = async url => {
    if (String(url) === fx.source)
      return Response.json([{ base: "USD", target: "INR", fx_rate: 75, api_timestamp: "Dec 26, 2026, 5:30:00 AM" }]);
    if (String(url).includes("api.frankfurter.dev"))
      return Response.json([{ base: "USD", quote: "INR", date: "2026-12-26", rate: 75 }]);
    return new Response(null, { status: 503 });
  };
  const result = await comparePrices(invoice(), { fetcher, fallbackFetcher: fetcher, now });
  const rows = result.rows.filter(row => row.providerSlug === "skydo");
  assert.equal(rows.length, 1);
  assert.equal(rows[0]?.profileAssessment?.priceApplicable, true);
  assert.equal(rows[0]?.basis, "published");
  assert.equal(rows[0]?.partial, false);
  assert.equal(rows[0]?.recipientAmount, 73318.5);
  assert.equal(rows[0]?.rateSource?.observedAt, fx.observedAt);
});

test("reject unsupported routes, stale rates, missing benchmarks and inconsistent tiers", () => {
  const input = invoice();
  assert.equal(skydoInvoicePrice(input, null, 75, 1000, now), null);
  assert.equal(skydoInvoicePrice(input, fx, undefined, 1000, now), null);
  assert.equal(skydoInvoicePrice(input, fx, 66, 1000, now), null);
  assert.equal(skydoInvoicePrice(input, fx, 75, 1000, new Date(now.getTime() + 600_000)), null);
  assert.equal(skydoInvoicePrice(invoice("EUR","DE",2000), fx, 75, 2001, now), null);
  assert.equal(skydoInvoicePrice(invoice("EUR","DE",2000), fx, 75, null, now), null);
  for (const invalid of [invoice("USD","CA"), invoice("AED","AE"),
    { ...input, context: { ...input.context!, purpose: "salary" as const } },
    { ...input, context: { ...input.context!, paymentMethod: "wire" as const } },
    { ...input, context: { ...input.context!, direction: "receive" as const } },
    { ...input, context: { ...input.context!, profile: "personal" as const } }]) {
    assert.equal(skydoInvoicePrice(invalid, fx, 75, 1000, now), null);
  }
});
