import { describe, expect, it } from "vitest";
import { payoutCurrency, payoutMedian, payoutSpread } from "./widget-payouts";

describe("payout ticker", () => {
  it("uses the middle of the visible payouts, including half a minor unit for an even group", () => {
    expect(payoutMedian([100, 102, 99])).toBe(100);
    expect(payoutMedian([106, 101, 100, 85])).toBe(100.5);
    expect(payoutMedian([100])).toBeNull();
    expect(payoutMedian([0, 0])).toBeNull();
    expect(payoutMedian([])).toBeNull();
  });

  it("shows a direction even for differences smaller than a basis point", () => {
    expect(payoutSpread(100001, 100000, "bps")).toEqual({ direction: 1, value: "<1 bps" });
    expect(payoutSpread(99999, 100000, "%")).toEqual({ direction: -1, value: "<0.01%" });
    expect(payoutSpread(1000, 1000, "%")).toEqual({ direction: 0, value: "0.00%" });
    expect(payoutSpread(999, 1000, "bps")).toEqual({ direction: -1, value: "10 bps" });
    expect(payoutSpread(1003, 1000, "%")).toEqual({ direction: 1, value: "0.30%" });
  });
});

describe("provider carousel amount due", () => {
  it("compares the same rounded amount that visitors see", () => {
    const eur = payoutCurrency("EUR");
    expect(eur.units(900.005)).toBe(eur.parseBill("900.01"));
    expect(eur.parseBill(" 1,000.00 ")).toBe(100000);
    expect(eur.amount(eur.parseBill("1000")! - eur.units(999.99))).toBe("0.01");
    expect(eur.amount(eur.units(1002) - eur.parseBill("1000")!)).toBe("2.00");
  });

  it("uses whole yen and thousandths of a Kuwaiti dinar", () => {
    const jpy = payoutCurrency("JPY");
    expect(jpy.units(1000.5)).toBe(1001);
    expect(jpy.parseBill("1000.1")).toBeNull();
    expect(jpy.display(1000.5)).toBe("1,001");
    const kwd = payoutCurrency("KWD");
    expect(kwd.parseBill("12.003")).toBe(12003);
    expect(kwd.amount(12003)).toBe("12.003");
  });

  it("leaves blank amounts optional and rejects invalid or too precise amounts", () => {
    const eur = payoutCurrency("EUR");
    expect(eur.parseBill(" ")).toBeUndefined();
    for (const input of ["0", "1.333", "-3", "1e3", "1,23", "3.5.2", "1000000000000"]) {
      expect(eur.parseBill(input)).toBeNull();
    }
  });
});
