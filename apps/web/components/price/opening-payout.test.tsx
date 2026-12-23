import { describe, expect, it } from "vitest";
import { renderToReadableStream } from "react-dom/server.browser";
import type { PriceCheckResult } from "@railor/core";
import { OpeningPayout } from "./opening-payout";

const initial = { from: "USD", to: "INR", amount: 1000, market: true, context: {
  profile: "personal", country: "US", direction: "send", purpose: "personal",
} } as const;
const result = {
  input: { sourceCurrency: "USD", destinationCurrency: "INR", amount: 1000, includeMarket: true, context: initial.context },
  rows: [{ providerSlug: "wise", providerName: "Sample", basis: "live_public", recipientAmount: 85123.5, rate: 85.55,
    feeAmount: 5, costComplete: true, partial: false, observedAt: new Date().toISOString(),
    profileAssessment: { status: "unconfirmed", priceApplicable: true } }],
} as PriceCheckResult;

async function render(first: PriceCheckResult | null, complete: Promise<{ result: PriceCheckResult | null }>) {
  const stream = await renderToReadableStream(<OpeningPayout first={Promise.resolve(first)} complete={complete} initial={initial} />);
  return new Response(stream).text();
}

describe("opening payout", () => {
  it("can stream a validated amount before the final ranking resolves", async () => {
    let finish!: (value: { result: PriceCheckResult }) => void;
    const complete = new Promise<{ result: PriceCheckResult }>(resolve => { finish = resolve; });
    const stream = await renderToReadableStream(<div><OpeningPayout first={Promise.resolve(result)} complete={complete} initial={initial} /></div>);
    const reader = stream.pipeThrough(new TextDecoderStream()).getReader();
    const html = (await reader.read()).value;
    finish({ result: { ...result, rows: [{ ...result.rows[0]!, recipientAmount: 85555 }] } });
    expect(html).toContain("85,123.50");
    expect(html).toContain("Sample");
    expect(html).toContain("Public quote");
    expect(html).toContain("Check account eligibility");
    let final = "";
    for (;;) {
      const chunk = await reader.read();
      if (chunk.done) break;
      final += chunk.value;
    }
    expect(final).toContain("85,555.00");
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
