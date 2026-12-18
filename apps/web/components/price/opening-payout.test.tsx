import { describe, expect, it } from "vitest";
import { renderToReadableStream } from "react-dom/server.browser";
import type { PriceCheckResult } from "@railor/core";
import { OpeningPayout } from "./opening-payout";

const initial = { from: "USD", to: "INR", amount: 1000, market: true, context: {
  profile: "personal", country: "US", direction: "send", purpose: "personal",
} } as const;
const result = {
  input: { sourceCurrency: "USD", destinationCurrency: "INR", amount: 1000, includeMarket: true, context: initial.context },
  rows: [{ providerSlug: "sample", providerName: "Sample", basis: "live_public", recipientAmount: 85123.5, feeAmount: 5 }],
} as PriceCheckResult;

async function render(first: PriceCheckResult | null, complete: Promise<{ result: PriceCheckResult | null }>) {
  const stream = await renderToReadableStream(<OpeningPayout first={Promise.resolve(first)} complete={complete} initial={initial} />);
  return new Response(stream).text();
}

describe("opening payout", () => {
  it("can stream a validated amount before the final ranking resolves", async () => {
    const html = await render(result, new Promise(() => {}));
    expect(html).toContain("85,123.50");
    expect(html).toContain("Sample");
  });
  it("accepts a complete response when there is no early price", async () => {
    expect(await render(null, Promise.resolve({ result }))).toContain("85,123.50");
  });
  it("rejects previous amounts, expired prices and ineligible rows", async () => {
    const complete = Promise.resolve({ result: null });
    expect(await render({ ...result, input: { ...result.input, amount: 999 } }, complete)).not.toContain("85,123.50");
    for (const patch of [{ expiresAt: new Date(0).toISOString() }, { profileAssessment: { status: "not_supported" } }]) {
      expect(await render({ ...result, rows: [{ ...result.rows[0], ...patch }] } as PriceCheckResult, complete)).not.toContain("85,123.50");
    }
  });
});
