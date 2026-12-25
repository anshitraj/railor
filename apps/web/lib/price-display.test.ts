import { describe, expect, it } from "vitest";
import type { PriceCheckInput, PriceRow } from "@railor/core";
import { pricingSourceLabel, cashNeededInfo, demoteCashFirst, freshComparison, isCashFirstProvider, marketReferenceAge, needsCashPayment, overviewDeliveryRange, priceCollectedLabel, priceFreshness, providerIdentity, specialOfferInfo } from "./price-display";
const input: PriceCheckInput = { sourceCurrency: "USD", destinationCurrency: "INR", destinationCountry: "IN", amount: 1000, context: { profile: "personal", direction: "receive", country: "IN", purpose: "personal" } };
const now = Date.parse("2026-10-30T00:00:00Z");
const row = { providerSlug: "market:remitly", basis: "market_estimate", partial: false, costComplete: true, observedAt: "2026-10-29T21:00:00Z", publicComparison: { amount: 1000, sourceCurrency: "USD", destinationCurrency: "INR", sourceCountry: "US", destinationCountry: "IN", freshUntil: "2026-10-30T21:00:00Z" } } as PriceRow;
describe("fresh public comparison display", () => {
  it("reserves live labels for fresh complete direct prices and flags estimates and discounts",()=>{
    const direct:PriceRow={...row,providerSlug:"wise",basis:"live_public",publicComparison:undefined,
      feeAmount:1,rate:2,recipientAmount:198,observedAt:new Date(now).toISOString()};
    expect(pricingSourceLabel(direct,now)).toBe("Public quote");
    expect(pricingSourceLabel(direct,now+3600000)).toBe("Public quote");
    expect(pricingSourceLabel(direct,now+7200000)).toBe("Refresh required");
    expect(pricingSourceLabel({...direct,partial:true},now)).toBe("Public reference");
    expect(pricingSourceLabel({...direct,feeAmount:null},now)).toBe("Rate only");
    expect(pricingSourceLabel({...direct,rate:null},now)).toBe("Quote required");
    expect(pricingSourceLabel({...direct,observedAt:""},now)).toBe("Refresh required");
    expect(pricingSourceLabel({...direct,expiresAt:"invalid"},now)).toBe("Refresh required");
    expect(pricingSourceLabel({...direct,reportedDiscount:true,feeAmount:0},now)).toBe("Discounted price");
    expect(specialOfferInfo({reportedDiscount:true,notes:["Example waiver"]})).toMatchObject({title:"Promotional price",detail:"Example waiver"});
    expect(pricingSourceLabel({...direct,feeItems:[{label:"Sample",amount:-1}]},now)).toBe("Discounted price");
    expect(pricingSourceLabel({...direct,basis:"published"},now)).toBe("Calculated estimate");
    expect(pricingSourceLabel(row,now)).toBe("Comparison estimate");
  });
  it("includes a recent personal reference and keeps one provider identity", () => {
    expect(freshComparison(row, input, now)).toBe(true);
    expect(providerIdentity("market:remitly")).toBe(providerIdentity("remitly"));
  });
  it("expires at 24 hours and rejects future or missing collection times", () => {
    expect(freshComparison(row, input, Date.parse(row.publicComparison!.freshUntil))).toBe(false);
    expect(freshComparison({ ...row, observedAt: "" }, input, now)).toBe(false);
    expect(freshComparison({ ...row, observedAt: "2026-10-31T00:00:00Z" }, input, now)).toBe(false);
  });
  it("does not pass consumer observations off as commercial prices", () => {
    for (const profile of ["business", "freelancer", "sole_proprietor"] as const) expect(freshComparison(row, { ...input, context: { ...input.context!, profile } }, now)).toBe(false);
    expect(freshComparison(row, { ...input, context: { ...input.context!, purpose: "services" } }, now)).toBe(false);
  });
  it("rejects different sender countries, destinations and amounts", () => {
    const send = { ...input, context: { ...input.context!, direction: "send" as const, country: "US" } };
    expect(freshComparison(row, send, now)).toBe(true);
    expect(freshComparison(row, { ...send, context: { ...send.context!, country: "CA" } }, now)).toBe(false);
    expect(freshComparison(row, { ...input, amount: 2000 }, now)).toBe(false);
    expect(freshComparison(row, { ...input, destinationCountry: "GB" }, now)).toBe(false);
    expect(freshComparison({ ...row, publicComparison: { ...row.publicComparison!, destinationCountry: null } }, input, now)).toBe(false);
  });
  it("keeps partial costs and contradicted sources out of fresh provider prices", () => {
    expect(freshComparison({ ...row, partial: true }, input, now)).toBe(false);
    expect(freshComparison({ ...row, webChecks: [{ state: "contradicted" }] as PriceRow["webChecks"] }, input, now)).toBe(false);
  });
});

describe("specialOfferInfo", () => {
  it("extracts one-time special offer details from Ria and Instarem promo quotes", () => {
    const riaOffer = specialOfferInfo({
      publicOffer: { kind: "first_transfer", fundingMethod: "Bank account", payoutMethod: "Bank deposit", displayUntil: "2026-11-30T00:00:00Z" },
      notes: [
        "Read directly from Ria’s public calculator for US → IN (bank account to bank deposit).",
        "Includes Ria’s new-customer promotional rate (93.6277); standard bank-deposit rate shown is 92.64.",
      ],
    });
    expect(riaOffer).toMatchObject({
      badge: "Special offer",
      title: "One-time special offer",
      detail: "Includes Ria’s new-customer promotional rate (93.6277); standard bank-deposit rate shown is 92.64.",
      extra: "Applies to a one-time first transfer (Bank account → Bank deposit).",
    });
  });

  it("falls back to funding/payout details when publicOffer has no promo note", () => {
    const generic = specialOfferInfo({
      publicOffer: { kind: "first_transfer", fundingMethod: "US bank account", payoutMethod: "Bank deposit", displayUntil: "2026-11-30T00:00:00Z" },
      notes: ["Public quote from provider calculator."],
    });
    expect(generic?.detail).toContain("One-time first-transfer offer for US bank account → Bank deposit");
  });

  it("formats corridor offers and returns null for standard quotes", () => {
    const promo = specialOfferInfo({ publicOffer: undefined, notes: [] }, {
      headline: "$0 fee on first transfer",
      terms: "Applies to bank-funded transfers up to $1,000.",
      newCustomersOnly: true,
      endsAt: "2026-12-31T00:00:00Z",
    });
    expect(promo).toMatchObject({
      badge: "Special offer",
      title: "$0 fee on first transfer",
      detail: "Applies to bank-funded transfers up to $1,000.",
      extra: "Ends 31 Dec 2026",
    });
    expect(specialOfferInfo({ publicOffer: undefined, notes: [] }, null)).toBeNull();
  });
});

describe("marketReferenceAge", () => {
  const viewedAt = Date.parse("2026-10-30T12:00:00Z");
  it.each([
    ["2026-10-30T11:59:45Z", "Updated just now"],
    ["2026-10-30T11:57:30Z", "Updated 2 min ago"],
    ["2026-10-30T08:01:00Z", "Updated 3 h ago"],
    ["2026-10-29T12:00:00Z", "Updated 29 Oct"],
    ["2025-10-29T12:00:00Z", "Updated 29 Oct 2025"],
    ["2026-10-30T12:10:00Z", null],
    ["", null],
    ["invalid", null],
  ])("shows the age of %s only when reliable", (observedAt, expected) => {
    expect(marketReferenceAge(observedAt, viewedAt)).toBe(expected);
  });
});

describe("overviewDeliveryRange", () => {
  it.each([
    ["Same day to 1–3 business days", "Same day – 3 business days"],
    ["Minutes to 2 working days", "Minutes – 2 working days"],
    ["1–2 hours to 3–5 days", "1 hour – 5 days"],
    ["1-3 business days", "1–3 business days"],
    ["Up to 2 days", "Up to 2 days"],
    ["Instant", "Instant"],
    ["Minutes (Express) to 3–5 days", "Minutes (Express) to 3–5 days"],
  ])("displays %s without inventing an ETA", (input, expected) => {
    expect(overviewDeliveryRange(input)).toBe(expected);
  });
});

describe("published estimate freshness", () => {
  it("does not label a daily fix as live when it was just read", () => {
    const observedAt = "2026-12-04T10:00:00Z";
    const rateSource = { label: "Daily reference calculated from Bank of Canada, 3 Dec", url: "https://example.org", observedAt };
    const row = { basis: "published", observedAt, rateSource } as const;
    expect(priceCollectedLabel(row)).toContain(rateSource.label);
    const label = priceFreshness(row, Date.parse(observedAt));
    expect(label.text).toBe("Daily FX · Schedule 4 Dec");
    expect(label.title).toContain("Bank of Canada, 3 Dec");
  });
  const checkNow = Date.parse("2026-12-04T10:05:00Z");

  it("shows live FX freshness alongside the verified schedule date when a live rateSource is present", () => {
    const fresh = priceFreshness(
      {
        basis: "published",
        observedAt: "2026-12-04T00:00:00.000Z",
        rateSource: { label: "Wise public rate", url: "https://dashx.xyz/pricing", observedAt: "2026-12-04T10:00:00Z" },
      },
      checkNow,
    );
    expect(fresh.text).toBe("Live FX · Schedule 4 Dec");
    expect(fresh.tone).toBe("schedule");
    expect(fresh.title).toContain("Live FX rate collected");
    expect(fresh.title).toContain("Fee schedule verified 4 Dec 2026");
    expect(
      priceCollectedLabel({
        basis: "published",
        observedAt: "2026-12-04T00:00:00.000Z",
        rateSource: { label: "Wise public rate", url: "https://dashx.xyz/pricing", observedAt: "2026-12-04T10:00:00Z" },
      }),
    ).toBe("Live FX 4 Dec, 10:00 UTC · Schedule 4 Dec");
  });

  it("falls back to Fee schedule date when no live rateSource is present", () => {
    const plain = priceFreshness({ basis: "published", observedAt: "2026-12-04T00:00:00.000Z" }, checkNow);
    expect(plain.text).toBe("Fee schedule · 4 Dec");
    expect(plain.tone).toBe("schedule");
  });
});

describe("cash-first detection (Ria bank-to-bank vs cash-only)", () => {
  it("does not badge or demote Ria live bank-to-bank quotes", () => {
    const bankQuote: Partial<PriceRow> = {
      providerSlug: "ria",
      basis: "live_public",
      product: { id: "ria:us-bank", label: "Ria · bank transfer to bank deposit" },
      paymentMethods: ["local_bank", "transfer_service"],
    };
    expect(needsCashPayment("ria", bankQuote)).toBe(false);
    expect(isCashFirstProvider("ria", bankQuote)).toBe(false);
    expect(cashNeededInfo("ria", bankQuote)).toBeNull();

    const fundingLabelQuote: Partial<PriceRow> = {
      providerSlug: "ria",
      basis: "live_public",
      fundingLabel: "ACH bank transfer",
    };
    expect(needsCashPayment("ria", fundingLabelQuote)).toBe(false);

    const rows = [
      { providerSlug: "ria", quote: bankQuote as PriceRow },
      { providerSlug: "wise" },
      { providerSlug: "remitly" },
      { providerSlug: "xe" },
    ];
    expect(demoteCashFirst(rows).map((r) => r.providerSlug)).toEqual(["ria", "wise", "remitly", "xe"]);
  });

  it("keeps cash-funded, cash-pickup, and unknown-funding Ria quotes flagged and demoted", () => {
    expect(needsCashPayment("ria")).toBe(true);
    expect(needsCashPayment("ria", { basis: "published" })).toBe(true);
    expect(needsCashPayment("ria", { fundingLabel: "Cash at agent", paymentMethods: ["local_bank"] })).toBe(true);
    expect(needsCashPayment("ria", { fundingLabel: "Bank account → Cash pickup", paymentMethods: ["local_bank"] })).toBe(true);
    expect(cashNeededInfo("ria", { fundingLabel: "Cash" })).toMatchObject({ badge: "Cash" });

    const cashRows = [
      { providerSlug: "ria", quote: { fundingLabel: "Cash at agent" } as PriceRow },
      { providerSlug: "wise" },
      { providerSlug: "remitly" },
      { providerSlug: "xe" },
    ];
    expect(demoteCashFirst(cashRows).map((r) => r.providerSlug)).toEqual(["wise", "remitly", "xe", "ria"]);
  });
});
