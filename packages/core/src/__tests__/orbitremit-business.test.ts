import { describe, expect, it, vi } from "vitest";
import { comparePrices, type PriceCheckInput } from "../pricing.js";
import { businessSendEvidence } from "../public-pricing/business-send.js";
import { isActionableCompleteQuote } from "../public-pricing/live-completeness.js";
import { orbitRemitPublicPrice } from "../public-pricing/retail-calculators.js";

const now = new Date("2026-12-26T07:00:00Z");
function send(to = "USD", country = "US", amount = 900): PriceCheckInput {
  return {
    sourceCurrency: "AUD", destinationCurrency: to, destinationCountry: country, amount,
    context: { country: "AU", direction: "send", profile: "business", purpose: "services", paymentMethod: "local_bank" },
  };
}

// Synthetic rates deliberately put the welcome price well above the standard one.
function calculator(to: string, fee: number, rate = 2, edits: { quote?: object; charge?: object } = {}) {
  const principals: number[] = [];
  const fetcher: typeof fetch = async (url, options) => {
    const endpoint = new URL(String(url));
    const currencies = { send_currency: "AUD", payout_currency: to };
    if (endpoint.hostname !== "www.orbitremit.com") return new Response(null, { status: 503 });
    if (endpoint.pathname === "/api/rates") {
      const request = JSON.parse(String(options?.body));
      expect(request).toMatchObject({ sendCurrency: "AUD", payoutCurrency: to, recipientType: "bank_account", focus: "send" });
      const amount = Number(request.amount);
      principals.push(amount);
      const attributes = {
        ...currencies, send_amount: amount.toFixed(2), payout_amount: (amount * 3).toFixed(2), rate: 3, promotion_rate: 3,
        standard_send_amount: amount.toFixed(2), standard_rate: rate, standard_payout_amount: (amount * rate).toFixed(2),
        created_at: "2026-12-26 06:59:39", ...edits.quote,
      };
      return Response.json({ type: "success", data: { data: { attributes } } });
    }
    expect(endpoint.pathname).toBe("/api/fees");
    const q = endpoint.searchParams;
    expect([q.get("send"), q.get("payout"), q.get("type")]).toEqual(["AUD", to, "bank_account"]);
    principals.push(Number(q.get("amount")));
    return Response.json({ status: "success", data: {
      ...currencies, fee: fee.toFixed(2), send_amount: q.get("amount"), recipient_type: "bank_account", ...edits.charge,
    } });
  };
  return { fetcher, principals };
}

describe("OrbitRemit Australian business prices", () => {
  it.each([
    ["INR", "IN", 0, "india", "Same working day"],
    ["GBP", "GB", 0, "united-kingdom", "1–3 business days"],
    ["USD", "US", 4, "usa", "1–3 business days"],
    ["PHP", "PH", 4, "philippines", "Same working day"],
  ] as const)("checks the standard amount and the bank fee for %s inside the same debit", async (to, country, fee, page, delivery) => {
    const input = send(to, country, 850.17);
    const { fetcher, principals } = calculator(to, fee);
    const { rows } = await comparePrices(input, { fetcher, now });
    const price = rows.find(r => r.providerSlug === "orbitremit" && r.basis === "live_public");
    const principal = Number((input.amount - fee).toFixed(2));
    expect(principals).toEqual([principal, principal]);
    expect(price).toMatchObject({
      senderCountry: "AU", requestedProfile: "business", costComplete: true, partial: false,
      product: { id: "orbitremit:au-" + country.toLowerCase() + "-business-bank" },
      source: { url: "https://www.orbitremit.com/" + page }, observedAt: "2026-12-26T06:59:39.000Z",
      observedMethods: { payIn: "", payOut: "Bank deposit" }, delivery,
      feeAmount: fee, feeCurrency: "AUD", rate: 2, recipientAmount: Number((principal * 2).toFixed(2)),
      profileAssessment: { priceApplicable: true, status: "unconfirmed" },
    });
    expect(price?.publicOffer).toBeUndefined();
    expect(isActionableCompleteQuote(price!)).toBe(true);
    const proof = businessSendEvidence(input, price!, null);
    expect(proof?.url).toContain("Creating-a-business-account");
    expect(proof?.bankFunding?.url).toContain("payment-options");
    expect(price?.profileAssessment?.sources).toContainEqual(expect.objectContaining({ url: proof?.url }));
    for (const edit of [
      { product: undefined }, { requestedProfile: undefined }, { feeAmount: fee + 1 }, { reportedDiscount: true },
      { source: { label: "Other", url: "https://example.invalid/" } }, { observedMethods: { payIn: "Card", payOut: "Bank deposit" } },
    ]) expect(businessSendEvidence(input, { ...price!, ...edit }, null)).toBeNull();
    expect(businessSendEvidence({ ...input, amount: 850 }, price!, null)).toBeNull();
  });

  it("does not request a company price for an unreviewed route, funding method or purpose", async () => {
    const request = send();
    const fetcher = vi.fn<typeof fetch>();
    for (const input of [
      send("USD", "LK"), send("EUR", "DE"), send("INR", "IN", 99.019), send("PHP", "PH", 10),
      { ...request, context: { ...request.context!, purpose: "salary" as const } },
      { ...request, context: { ...request.context!, paymentMethod: "card" as const } },
      { ...request, context: { ...request.context!, country: "NZ" } },
    ]) expect(await orbitRemitPublicPrice(input, fetcher, now)).toBeNull();
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("requires a fresh standard payout and the exact principal, units, amount and type on the fee", async () => {
    const cases = [
      ...[{ standard_rate: undefined }, { standard_payout_amount: undefined }, { standard_send_amount: undefined },
        { standard_send_amount: 900 }, { send_amount: 896.01 }, { standard_payout_amount: 1792.02 },
        { payout_currency: "CAD" }, { created_at: undefined }, { created_at: "2026-12-26 06:49:59" },
        { created_at: "2026-12-26 07:01:30" }].map(quote => ({ quote })),
      ...[{ fee: 0 }, { fee: 7 }, { send_currency: "CAD" }, { send_amount: 900 }, { send_amount: undefined },
        { recipient_type: "wallet" }, { recipient_type: undefined }].map(charge => ({ charge })),
    ];
    for (const edits of cases) {
      const { fetcher } = calculator("USD", 4, 2, edits);
      expect(await orbitRemitPublicPrice(send(), fetcher, now)).toBeNull();
    }
  });

  it("checks the waiver independently from the transfer cap and the PHP delivery threshold", async () => {
    const run = (input: PriceCheckInput, fee: number, rate: number) =>
      orbitRemitPublicPrice(input, calculator(input.destinationCurrency, fee, rate).fetcher, now);
    expect(await run(send("USD", "US", 10_000), 4, 1)).toBeNull();
    expect(await run(send("USD", "US", 10_000), 0, 1)).toMatchObject({ feeAmount: 0 });
    expect(await run(send("USD", "US", 80_001), 0, 1)).toBeNull();
    expect(await run(send("INR", "IN", 30_001), 0, 50)).toBeNull();
    expect(await run(send("PHP", "PH", 125_001), 0, 40)).toBeNull();
    expect((await run(send("PHP", "PH", 1254), 4, 40))?.delivery).toBe("Same working day");
    expect((await run(send("PHP", "PH", 1255), 4, 40))?.delivery).toBe("1–2 business days");
  });
});
