import { afterEach, describe, expect, it, vi } from "vitest";
import type { PriceCheckInput } from "../pricing.js";
import { onepipPublicPrice } from "../public-pricing/onepip.js";
import { localEstimates } from "../public-pricing/business-estimates.js";
import { isActionableCompleteQuote } from "../public-pricing/live-completeness.js";
import { clearSharedCache } from "../public-pricing/shared-cache.js";

const now = new Date("2026-12-26T04:00:00Z");
const send = (destinationCurrency = "MYR", destinationCountry = "MY"): PriceCheckInput => ({
  amount: 1000, sourceCurrency: "SGD", destinationCountry, destinationCurrency,
  context: { country: "SG", direction: "send", purpose: "services", profile: "business" },
});

function mock(error = "") {
  return vi.fn<typeof fetch>(async (url, options) => {
    const { pathname, searchParams } = new URL(String(url));
    if (error === "pause") return new Response(null, { status: 429 });
    if (pathname === "/FXRates/GetRateAmount") {
      const fromAmount = Number(searchParams.get("fromAmount"));
      return Response.json({ fromAmount, fromCurrency: "SGD",
        toCurrency: error === "wrong pair" ? "XXX" : searchParams.get("toCurrency"),
        toAmount: fromAmount * (fromAmount === 1000 ? 10 : 9.8) },
      { headers: { Age: error === "old" ? "300" : "0" } });
    }
    const { AmountIHave } = JSON.parse(String(options?.body));
    const common = { currencyCode: "SGD", chargesCurrencyCode: error === "foreign fee" ? "USD" : "SGD" };
    if (error === "timeout" && AmountIHave < 1000) throw Error("Timed out");
    return Response.json({ serviceStatus: { title: "SUCCESS", code: 200 }, output: [
      { ...common, chargeType: "Incoming", finalAmount: 2 },
      { ...common, chargeType: error === "duplicate" ? "Incoming" : "Outgoing",
        finalAmount: error === "changed" && AmountIHave < 1000 ? 9 : 8 },
    ] });
  });
}

afterEach(clearSharedCache);

describe("ONEPIP business calculator", () => {
  it.each([["MYR","MY"], ["PHP","PH"], ["IDR","ID"], ["INR","IN"]])("rechecks the %s payout and both fees against the total budget", async (to, country) => {
    const input = send(to, country);
    const fetcher = mock();
    const row = (await onepipPublicPrice(input, fetcher, now))!;
    expect(row).toMatchObject({ partial: true, costComplete: false, feeAmount: 10, rate: 9.8, recipientAmount: 9702 });
    expect(isActionableCompleteQuote(row)).toBe(false);
    expect(fetcher).toHaveBeenCalledTimes(4);
    expect(JSON.parse(String(fetcher.mock.calls[3]?.[1]?.body))).toEqual({
      AmountIHave: 990, AmountIWant: 9702, CurrencyIHave: "SGD", CurrencyIWant: to, SelectedCountry: "SG",
    });
    expect(localEstimates(input, row)).toMatchObject([{ slug: "onepip", value: 9702, principal: 990, charge: 10 }]);
    expect(localEstimates(input, { ...row, feeAmount: 0 })).toEqual([]);
    expect(localEstimates(input, { ...row, recipientAmount: 10000 })).toEqual([]);
    expect(localEstimates({ ...input, amount: 999 }, row)).toEqual([]);
  });
  it.each(["foreign fee", "wrong pair", "old", "changed", "duplicate", "timeout"])("rejects %s", async error => {
    expect(await onepipPublicPrice(send(), mock(error), now)).toBeNull();
  });
  it("requires a reviewed route and stops on throttling", async () => {
    const fetcher = mock("pause");
    const input = send();
    for (const candidate of [send("INR","GB"), send("USD","US"),
      { ...input, context: { ...input.context!, profile: "personal" as const } },
      { ...input, context: { ...input.context!, direction: "receive" as const } }]) {
      expect(await onepipPublicPrice(candidate, fetcher, now)).toBeNull();
    }
    expect(fetcher).not.toHaveBeenCalled();
    await onepipPublicPrice(input, fetcher, now);
    await onepipPublicPrice(input, fetcher, now);
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
});
