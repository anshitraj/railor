import { beforeEach, describe, expect, it, vi } from "vitest";
import type { PriceCheckInput } from "../pricing.js";
import type { RemittanceSample } from "../public-pricing/remittances.js";

const samples = vi.hoisted(() => [] as RemittanceSample[]);
vi.mock("../public-pricing/data/world-bank-remittances.json", () => ({
  default: {
    attribution: "Synthetic survey", period: "2026 Q1", license: "CC BY 4.0",
    sourceUrl: "https://example.test/survey",
    providers: [
      { slug: "example-transfer", name: "Example Transfer", type: "Money Transfer Operator" },
      { slug: "fictional-bank", name: "Fictional Bank", type: "Bank" },
    ],
    samples,
  },
}));

const now = new Date("2026-04-08T12:00:00Z");
const context = { country: "DE", direction: "send", profile: "personal", purpose: "personal" } as const;
const input: PriceCheckInput = {
  sourceCurrency: "EUR", destinationCurrency: "INR", destinationCountry: "IN",
  amount: 400, includeMarket: true, context,
};
const sample: RemittanceSample = {
  provider: "example-transfer", sourceCountry: "DEU", sourceCountryName: "Germany",
  destinationCountry: "IND", destinationCountryName: "India", sourceCurrency: "EUR",
  amount: 400, fee: 8, fxMarginPct: 2, totalCostPct: 4, transparent: true,
  paymentMethod: "Bank account transfer", pickupMethod: "Bank account",
  delivery: "Same day", observedAt: "2026-03-01",
};

async function model(...records: Partial<RemittanceSample>[]) {
  samples.push(...records.map(record => ({ ...sample, ...record })));
  return import("../public-pricing/survey-estimates.js");
}

describe("illustrative survey costs", () => {
  beforeEach(() => {
    samples.length = 0;
    vi.resetModules();
  });

  it("only refreshes the FX reference, preserves the fee and date, and cannot pose as a quote", async () => {
    const { surveyEstimates } = await model({});
    const [example] = surveyEstimates(input, 100, now);
    expect(example).toMatchObject({
      providerName: "Example Transfer", observedAt: "2026-03-01", fee: 8, amount: 400,
      fxMarginPct: 2, estimatedPayout: 38_416, referenceRate: 100,
      source: { url: "https://example.test/survey", label: "Synthetic survey (2026 Q1, CC BY 4.0)" },
    });
    expect(example?.assumption).toContain("does not confirm INR payout");
    for (const key of ["basis", "recipientAmount", "rate", "delivery", "costComplete"]) {
      expect(example).not.toHaveProperty(key);
    }
    const [updated] = surveyEstimates(input, 105, now);
    expect(updated).toEqual({ ...example, referenceRate: 105, estimatedPayout: 40_336.8 });
  });

  it("requires personal sending, matching countries and currencies, and exactly the sampled amount", async () => {
    const { surveyEstimates } = await model({});
    const mismatches: Partial<PriceCheckInput>[] = [
      { context: undefined }, { context: { ...context, country: "FR" } },
      { context: { ...context, direction: "receive" } }, { context: { ...context, profile: "freelancer" } },
      { context: { ...context, purpose: "services" } }, { includeMarket: false },
      { amount: 400.01 }, { destinationCountry: undefined }, { destinationCurrency: "USD" },
      { destinationCountry: "PH", destinationCurrency: "PHP" }, { sourceCurrency: "USDT" },
    ];
    for (const change of mismatches) expect(surveyEstimates({ ...input, ...change }, 100, now)).toEqual([]);
    for (const reference of [NaN, Infinity, -1, 0, Number.MAX_VALUE]) {
      expect(surveyEstimates(input, reference, now)).toEqual([]);
    }
    expect(surveyEstimates(input, 100, new Date(NaN))).toEqual([]);
  });

  it("omits incomplete, inconsistent, future and ambiguous evidence", async () => {
    const { surveyEstimates } = await model(
      {}, { fee: 4, totalCostPct: 3 },
      { pickupMethod: "Cash", transparent: false }, { pickupMethod: "Debit card", fxMarginPct: null },
      { paymentMethod: "Credit card", fxMarginPct: 0, totalCostPct: 2 },
      { paymentMethod: "Debit card", fxMarginPct: -1, totalCostPct: 1 },
      { paymentMethod: "Cash", totalCostPct: 12 }, { paymentMethod: "Mobile money", totalCostPct: null },
      { provider: "fictional-bank", observedAt: "2026-04-09" },
    );
    expect(surveyEstimates(input, 100, now)).toEqual([]);
  });

  it("prefers a recent bank example over a cheaper alternative and honors method constraints", async () => {
    const { surveyEstimates } = await model(
      { fee: 4, totalCostPct: 3, observedAt: "2026-02-01" },
      { fee: 0, totalCostPct: 2, paymentMethod: "Credit card" }, {}, {},
      { provider: "fictional-bank" },
    );
    const rows = surveyEstimates(input, 100, now);
    expect(rows.map(row => row.fee)).toEqual([8, 8]);
    const check = (paymentMethod: "local_bank" | "wire" | "card" | "transfer_service") =>
      surveyEstimates({ ...input, context: { ...context, paymentMethod } }, 100, now);
    expect(check("local_bank")).toEqual(rows);
    expect(check("card").map(row => row.fee)).toEqual([0]);
    expect(check("wire")).toEqual([]);
    expect(check("transfer_service").map(row => row.providerSlug)).toEqual(["example-transfer"]);
  });

  it("rounds the scenario in the requested currency and maps known aliases only", async () => {
    const { surveyEstimates, surveyProviderSlug } = await model({ destinationCountry: "JPN" });
    const [row] = surveyEstimates({ ...input, destinationCountry: "JP", destinationCurrency: "JPY" }, 170.2, now);
    expect(row?.estimatedPayout).toBe(Math.round(392 * 170.2 * 0.98));
    expect(surveyProviderSlug("market:WorldRemit")).toBe("world-remit");
    expect(surveyProviderSlug("moneymatch-transfer")).toBe("moneymatch");
    expect(surveyProviderSlug("sample-via-another")).toBe("sample-via-another");
  });
});
