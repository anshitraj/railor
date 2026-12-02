import { describe, expect, it } from "vitest";
import { feeDeductedPayout, normalizeFeeOnTopPayout } from "../public-pricing/net-payout.js";

describe("net-payout fee normalization", () => {
  it("deducts fee-on-top charges so recipientAmount reflects the true net payout for the send budget", () => {
    // Taptap Send: $100 @ 93.170 INR with $1.99 fee on top -> 9,317.00 - 185.41 = 9,131.59 INR
    expect(feeDeductedPayout(100, 1.99, 93.17)).toBe(9131.59);
    expect(feeDeductedPayout(1000, 1.99, 93.17)).toBe(92984.59);
    expect(normalizeFeeOnTopPayout(9317, 100, 1.99, 93.17)).toBe(9131.59);
    expect(normalizeFeeOnTopPayout(93170, 1000, 1.99, 93.17)).toBe(92984.59);
  });

  it("never double-deducts providers whose API already returned a fee-deducted payout", () => {
    // Wise / Paysend / TransferGo fee-inside: (1000 - 4.72) * 92.7153 = 92,277.72
    expect(normalizeFeeOnTopPayout(92277.72, 1000, 4.72, 92.7153)).toBe(92277.72);
    // TransferGo: (1000 - 3.99) * 120.96187 = 120,479.22
    expect(normalizeFeeOnTopPayout(120479.22, 1000, 3.99, 120.96187)).toBe(120479.22);
  });

  it("preserves zero-fee and unknown-fee quotes and returns null if the fee consumes the send amount", () => {
    expect(feeDeductedPayout(1000, 0, 93.17)).toBe(93170);
    expect(feeDeductedPayout(1000, null, 93.17)).toBe(93170);
    expect(feeDeductedPayout(1.5, 1.99, 93.17)).toBeNull();
    expect(normalizeFeeOnTopPayout(139.76, 1.5, 1.99, 93.17)).toBeNull();
  });
});
