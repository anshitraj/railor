import { describe, expect, it } from "vitest";
import { comparePrices, type PriceCheckInput } from "../pricing.js";

const now = new Date("2026-12-07T12:00:00Z");
const RATES: Record<string, number> = {
  SAR: 24.5,
  QAR: 25.2,
  KRW: 0.065,
  KES: 0.71,
  ZAR: 5.1,
  GEL: 35.8,
  ZMW: 4.38,
  USD: 91.5,
};

const receiveContext = (
  paymentMethod: NonNullable<PriceCheckInput["context"]>["paymentMethod"],
  profile: NonNullable<PriceCheckInput["context"]>["profile"] = "personal",
): NonNullable<PriceCheckInput["context"]> => ({
  profile,
  country: "IN",
  direction: "receive",
  purpose: profile === "personal" ? "personal" : "services",
  paymentMethod,
});

// Simulate live public endpoints for exotic corridors: Wise returns 422 route unsupported,
// Revolut returns an indicative quote (which customer-profiles marks not_supported for India),
// and other public endpoints fail/return nothing.
const offlineFetcher: typeof fetch = async (url, init) => {
  const s = String(url);
  if (s.includes("wise.com/v3/quotes")) {
    const body = JSON.parse(String(init?.body ?? "{}")) as { sourceCurrency?: string; targetCurrency?: string; sourceAmount?: number };
    if (body.sourceCurrency === "USD" && body.targetCurrency === "INR") {
      const amount = body.sourceAmount ?? 1000;
      return Response.json({
        sourceAmount: amount,
        sourceCurrency: "USD",
        targetCurrency: "INR",
        rate: RATES.USD,
        expirationTime: "2026-12-07T12:30:00Z",
        paymentOptions: [{ payIn: "BANK_TRANSFER", payOut: "BANK_TRANSFER", disabled: false, sourceAmount: amount, targetAmount: (amount - 5) * RATES.USD!, fee: { total: 5 } }],
      });
    }
    return Response.json({ errors: [{ code: "error.route.not.supported", message: "Route not supported" }] }, { status: 422 });
  }
  if (s.includes("revolut.com/api/exchange/quote")) {
    const u = new URL(s);
    const from = u.searchParams.get("fromCurrency") ?? "GEL";
    const to = u.searchParams.get("toCurrency") ?? "INR";
    const requestMinor = Number(u.searchParams.get("amount") ?? "100000");
    const rate = (RATES[from] ?? 1) * 0.99;
    return Response.json({
      sender: { amount: requestMinor, currency: from },
      recipient: { amount: Math.round(requestMinor * rate), currency: to },
      rate: { from, to, rate, timestamp: now.getTime() },
      plans: [{ id: "STANDARD", fees: { total: { amount: 0, currency: from } } }],
    });
  }
  return new Response("{}", { status: 503 });
};

const fallbackFetcher: typeof fetch = async (url) => {
  const s = String(url);
  if (s.includes("api.frankfurter.dev/v2/rates")) {
    const u = new URL(s);
    const base = u.searchParams.get("base") ?? "";
    const quote = u.searchParams.get("quotes") ?? "";
    if (quote === "INR" && RATES[base]) {
      return Response.json([{ base, quote, rate: RATES[base], date: "2026-12-07" }]);
    }
  }
  return new Response("{}", { status: 503 });
};

describe("Getting paid into India (personal & wire transfer corridors)", () => {
  it.each([
    ["SAR", 1000, ["urpay", "moneygram", "paysend"]],
    ["QAR", 1000, ["ooredoo-money", "lulu-exchange", "moneygram"]],
    ["KRW", 100_000, ["sentbe", "gme-remit", "hanpass", "moin", "wirebarley", "moneygram"]],
    ["KES", 1000, ["mpesa-global", "moneygram"]],
    ["ZAR", 1000, ["mukuru", "hello-paisa", "moneygram"]],
  ])("surfaces sender-side Transfer app schedules for %s → INR on Getting paid", async (sourceCurrency, amount, expectedSlugs) => {
    const result = await comparePrices(
      { sourceCurrency, destinationCurrency: "INR", destinationCountry: "IN", amount, context: receiveContext("transfer_service") },
      { fetcher: offlineFetcher, fallbackFetcher, now },
    );
    const slugs = new Set(result.rows.map((r) => r.providerSlug));
    if (sourceCurrency === "SAR") {
      // A valid benchmark must not turn STC's fee into a bank deposit.
      expect(result.rows.find(r => r.providerSlug === "stc-bank")).toMatchObject({
        side: "payer", partial: true, publishedFeeOnly: true, feeAmount: 17.25, feeCurrency: "SAR",
        rate: null, recipientAmount: null,
      });
      // The current Enjaz range gives no specific India transfer fee.
      expect(slugs.has("enjaz")).toBe(false);
    }
    for (const expected of expectedSlugs) {
      expect(slugs.has(expected), `${sourceCurrency} missing ${expected}`).toBe(true);
      const row = result.rows.find((r) => r.providerSlug === expected)!;
      expect(row.side).toBe("payer");
      expect(row.partial).toBe(true);
      expect(row.recipientAmount).toBeGreaterThan(0);
    }
  });

  it("surfaces Georgia SWIFT wire banks for GEL → INR on International wire with correspondent caveat", async () => {
    const result = await comparePrices(
      { sourceCurrency: "GEL", destinationCurrency: "INR", destinationCountry: "IN", amount: 1000, context: receiveContext("wire") },
      { fetcher: offlineFetcher, fallbackFetcher, now },
    );
    const bog = result.rows.find((r) => r.providerSlug === "bank-of-georgia");
    const tbc = result.rows.find((r) => r.providerSlug === "tbc-bank");
    expect(bog).toMatchObject({ side: "payer", partial: true, feeAmount: 35, feeCurrency: "GEL" });
    expect(tbc).toMatchObject({ side: "payer", partial: true, feeAmount: 35, feeCurrency: "GEL" });
    expect(bog?.missing?.join(" ")).toContain("INR");
    expect(tbc?.missing?.join(" ")).toContain("INR");
  });

  it("never fabricates transfer app quotes for GEL → INR or ZMW → INR and flags Revolut not_supported", async () => {
    for (const sourceCurrency of ["GEL", "ZMW"]) {
      const result = await comparePrices(
        { sourceCurrency, destinationCurrency: "INR", destinationCountry: "IN", amount: 1000, context: receiveContext("transfer_service") },
        { fetcher: offlineFetcher, fallbackFetcher, now },
      );
      const eligible = result.rows.filter((r) => r.profileAssessment?.status !== "not_supported");
      expect(eligible).toEqual([]);
      const revolut = result.rows.find((r) => r.providerSlug === "revolut");
      expect(revolut?.profileAssessment?.status).toBe("not_supported");
    }
  });

  it("shows a Turkey-only service on Getting paid only when the money is sent in lira", async () => {
    const slugsFor = async (sourceCurrency: string) => (await comparePrices(
      { sourceCurrency, destinationCurrency: "INR", destinationCountry: "IN", amount: 1000, context: receiveContext("transfer_service") },
      { fetcher: offlineFetcher, fallbackFetcher: async () => Response.json([{ base: sourceCurrency, quote: "INR", rate: 80, date: "2026-12-07" }]), now },
    )).rows.map((r) => r.providerSlug);
    expect(await slugsFor("TRY")).toContain("papara");
    for (const sourceCurrency of ["USD", "EUR", "GBP"]) expect(await slugsFor(sourceCurrency)).not.toContain("papara");
  });

  it("keeps commercial local_bank freelancer receiving tables free of consumer transfer apps", async () => {
    const result = await comparePrices(
      { sourceCurrency: "USD", destinationCurrency: "INR", destinationCountry: "IN", amount: 1000, context: receiveContext("local_bank", "freelancer") },
      { fetcher: offlineFetcher, fallbackFetcher, now },
    );
    const slugs = new Set(result.rows.map((r) => r.providerSlug));
    expect(slugs.has("moneygram")).toBe(false);
    expect(slugs.has("paysend")).toBe(false);
    expect(slugs.has("infinity")).toBe(true);
    expect(slugs.has("skydo")).toBe(true);
  });
});
