import { describe, expect, it } from "vitest";
import { feeGaugePosition, feeLevel, feeMoney, feePercent, formatProviderFee, isUnquotedFxSpread } from "./fee-level";

describe("feeLevel", () => {
  it("rates a fee by its share of the amount sent", () => {
    expect(feeLevel(5, "USD", "USD", 1000)).toMatchObject({ level: "low", bps: 50 });
    expect(feeLevel(9.87, "USD", "USD", 1000)).toMatchObject({ level: "low", bps: 99 });
    expect(feeLevel(20, "USD", "USD", 1000)).toMatchObject({ level: "moderate", bps: 200 });
    expect(feeLevel(30, "usd", "USD", 1000)).toMatchObject({ level: "moderate", bps: 300 });
    expect(feeLevel(100, "USD", "USD", 1000)).toMatchObject({ level: "high", bps: 1000 });
  });

  it("treats a zero fee as low", () => {
    expect(feeLevel(0, "USD", "USD", 500)).toMatchObject({ level: "low", bps: 0 });
  });

  it("will not rate what it cannot compare", () => {
    expect(feeLevel(null, "USD", "USD", 1000)).toBeNull();
    expect(feeLevel(5, null, "USD", 1000)).toBeNull();
    expect(feeLevel(5, "EUR", "USD", 1000)).toBeNull();
    expect(feeLevel(5, "USD", "USD", 0)).toBeNull();
    expect(feeLevel(-1, "USD", "USD", 1000)).toBeNull();
  });
});

describe("fee formatting", () => {
  it("formats money and shares", () => {
    expect(feeMoney(5, "USD")).toBe("$5.00");
    expect(feePercent(0.005)).toBe("0.5%");
    expect(feePercent(0.0099)).toBe("0.99%");
    expect(feePercent(0.1)).toBe("10%");
  });

  it("keeps the gauge pin on the scale", () => {
    expect(feeGaugePosition(0)).toBe(0);
    expect(feeGaugePosition(250)).toBe(50);
    expect(feeGaugePosition(5000)).toBe(100);
  });
});

describe("formatProviderFee & isUnquotedFxSpread", () => {
  it("flags partial published $0 schedules and appends + FX spread", () => {
    const partialSchedule = { basis: "published", partial: true, feeAmount: 0, feeCurrency: "USD" };
    expect(isUnquotedFxSpread(partialSchedule)).toBe(true);
    expect(formatProviderFee(partialSchedule, "USD")).toBe("$0.00 + FX spread");
  });

  it("formats same-currency, cross-currency, feeBreakdown, and missing fees honestly", () => {
    expect(formatProviderFee({ basis: "live_public", partial: false, feeAmount: 9.87, feeCurrency: "USD" }, "USD")).toBe("$9.87");
    expect(formatProviderFee({ basis: "live_public", partial: false, feeAmount: 22.42, feeCurrency: "USD" }, "GBP")).toBe("$22.42");
    expect(formatProviderFee({ basis: "live_public", partial: true, feeAmount: null, feeCurrency: null, feeBreakdown: "0.50% FX margin + $1 local EUR fee" }, "USD")).toBe("0.50% FX margin + $1 local EUR fee");
    expect(formatProviderFee({ basis: "live_public", partial: true, feeAmount: null, feeCurrency: null }, "USD")).toBeNull();
  });
});
