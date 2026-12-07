import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import {
  calculateGlobalTransferCosts,
  corridorSearchContext,
  getCorridorIntelligence,
} from "./global-corridors";
import { isActionableCompleteQuote } from "../railor-tools";

describe("Global Corridor Intelligence Atlas & deterministic calculators", () => {
  it("returns verified statutory rules, local rails, and traps for global corridors outside India", () => {
    const usBr = getCorridorIntelligence({ fromCountry: "US", toCountry: "BR", fromCurrency: "USD", toCurrency: "BRL" });
    expect(usBr.corridor).toBe("USD → BRL");
    const brText = JSON.stringify(usBr);
    expect(brText).toContain("0% IOF");
    expect(brText).toContain("0.38% IOF");
    expect(brText).toContain("3.5% IOF");
    expect(brText).toContain("CPF");
    expect(brText).toContain("CNPJ");
    expect(brText).toContain("Pix");

    const caAu = getCorridorIntelligence({ fromCountry: "CA", toCountry: "AU", fromCurrency: "CAD", toCurrency: "AUD" });
    const caAuText = JSON.stringify(caAu);
    expect(caAuText).toContain("FINTRAC");
    expect(caAuText).toContain("AUSTRAC");
    expect(caAuText).toContain("SUSPENDED USDT");
    expect(caAuText).toContain("BSB");

    const jpGb = getCorridorIntelligence({ fromCountry: "JP", toCountry: "GB", fromCurrency: "JPY", toCurrency: "GBP" });
    const jpGbText = JSON.stringify(jpGb);
    expect(jpGbText).toContain("My Number");
    expect(jpGbText).toContain("1,000,000");
    expect(jpGbText).toContain("Sort Code");

    const aePh = getCorridorIntelligence({ fromCountry: "AE", toCountry: "PH", fromCurrency: "AED", toCurrency: "PHP" });
    const aePhText = JSON.stringify(aePh);
    expect(aePhText).toContain("3.6725");
    expect(aePhText).toContain("5% UAE VAT");
    expect(aePhText).toContain("50,000");
    expect(aePhText).toContain("InstaPay");

    const sgMy = getCorridorIntelligence({ fromCountry: "SG", toCountry: "MY", fromCurrency: "SGD", toCurrency: "MYR" });
    const sgMyText = JSON.stringify(sgMy);
    expect(sgMyText).toContain("PayNow");
    expect(sgMyText).toContain("DuitNow");
    expect(sgMyText).toContain("SGD 1,000");
  });

  it("computes deterministic Brazil IOF, UAE VAT, US cash excise, weekend markups, and flat-vs-% break-even", () => {
    const brExport = calculateGlobalTransferCosts({ amount: 4000, currency: "USD", scenario: "brazil_iof", brazilFlow: "export_inflow" });
    expect(brExport).toMatchObject({ iof_rate_pct: 0, iof_amount: 0, net_after_iof: 4000 });

    const brPersonal = calculateGlobalTransferCosts({ amount: 1000, currency: "USD", scenario: "brazil_iof", brazilFlow: "personal_inflow" });
    expect(brPersonal).toMatchObject({ iof_rate_pct: 0.38, iof_amount: 3.8, net_after_iof: 996.2 });

    const brOutbound = calculateGlobalTransferCosts({ amount: 1000, currency: "USD", scenario: "brazil_iof", brazilFlow: "outbound_general" });
    expect(brOutbound).toMatchObject({ iof_rate_pct: 3.5, iof_amount: 35 });

    const uaeVat = calculateGlobalTransferCosts({ amount: 5000, currency: "AED", scenario: "uae_vat_fee", baseFee: 15 });
    expect(uaeVat).toMatchObject({ uae_vat_5_pct_on_fee: 0.75, total_fee_incl_vat: 15.75 });

    const usTax = calculateGlobalTransferCosts({ amount: 1000, currency: "USD", scenario: "us_cash_excise" });
    expect(usTax).toMatchObject({ cash_or_money_order_tax_1_pct: 10, bank_ach_wire_or_card_tax: 0 });

    const flatVsPct = calculateGlobalTransferCosts({ amount: 15000, currency: "GBP", scenario: "flat_vs_pct_breakeven", flatFee: 3, pctRate: 0.3324 });
    expect(flatVsPct).toMatchObject({ winner_at_amount: "flat_fee", pct_fee_at_amount: 49.86, flat_savings_at_amount: 46.86 });

    const weekend = calculateGlobalTransferCosts({
      amount: 15000, currency: "GBP", scenario: "weekend_markup", freeAllowance: 1000, pctRate: 1, weekendPct: 1,
    });
    expect(weekend).toMatchObject({ amount_over_allowance: 14000, fair_usage_fee: 140, weekend_markup_fee: 150, combined_fee: 290 });

    const saudiVat = calculateGlobalTransferCosts({ amount: 5000, currency: "SAR", scenario: "saudi_vat_fee", baseFee: 15 });
    expect(saudiVat).toMatchObject({ saudi_vat_15_pct_on_fee: 2.25, total_fee_incl_vat: 17.25 });

    const mpesaCap = calculateGlobalTransferCosts({
      amount: 420000, currency: "KES", scenario: "wallet_cap_check", existingBalance: 150000, txCap: 250000, walletCap: 500000,
    });
    expect(mpesaCap).toMatchObject({
      combined_balance: 570000,
      fits_single_tx: false,
      min_splits_for_tx_cap: 2,
      fits_wallet_cap: false,
      remaining_wallet_headroom: 350000,
      wallet_overflow_amount: 70000,
      max_existing_balance_to_fit_full_amount: 80000,
    });
  });

  it("includes updated 2026 rules for PL KNF Conotoxia, ZA R2M SDA, KR MOEF ORIS, SA 15% VAT, and CN Alipay caps", () => {
    const pl = JSON.stringify(getCorridorIntelligence({ fromCountry: "DE", toCountry: "PL", fromCurrency: "EUR", toCurrency: "PLN" }));
    expect(pl).toContain("Conotoxia");
    expect(pl).toContain("REVOKED");

    const za = JSON.stringify(getCorridorIntelligence({ fromCountry: "ZA", toCountry: "GB", fromCurrency: "ZAR", toCurrency: "GBP" }));
    expect(za).toContain("R2,000,000");
    expect(za).toContain("Circular No. 6/2026");

    const kr = JSON.stringify(getCorridorIntelligence({ fromCountry: "KR", toCountry: "US", fromCurrency: "KRW", toCurrency: "USD" }));
    expect(kr).toContain("ORIS");
    expect(kr).toContain("USD 50,000");
    expect(kr).toContain("USD 100,000");

    const sa = JSON.stringify(getCorridorIntelligence({ fromCountry: "SA", toCountry: "PH", fromCurrency: "SAR", toCurrency: "PHP" }));
    expect(sa).toContain("15%");
    expect(sa).toContain("SARIE");
    expect(sa).toContain("3.75");

    const cn = JSON.stringify(getCorridorIntelligence({ fromCountry: "HK", toCountry: "CN", fromCurrency: "HKD", toCurrency: "CNY" }));
    expect(cn).toContain("CNY 50,000");
    expect(cn).toContain("SAFE");

    const nz = getCorridorIntelligence({ fromCountry: "NZ", toCountry: "AU", fromCurrency: "NZD", toCurrency: "AUD" });
    expect(nz.origin?.code).toBe("NZ");
  });

  it("never injects India terms (e-FIRA, Skydo, DashX) into non-INR corridor search contexts", () => {
    const mx = corridorSearchContext("USD", "MXN", "personal");
    expect(mx.railHint.toLowerCase()).not.toContain("fira");
    expect(mx.specialists).not.toContain("skydo");
    expect(mx.specialists).not.toContain("dashx");

    const gbEu = corridorSearchContext("GBP", "EUR", "personal");
    expect(gbEu.specialists).toContain("atlantic-money");
    expect(gbEu.region).toBe("GB");
  });

  it("promotes live all-in public calculators to complete while keeping FX-only and partial schedules incomplete", () => {
    // Atlantic Money live public quote (exact £3 fee + live FX + live payout) -> complete!
    expect(isActionableCompleteQuote({
      basis: "live_public", providerSlug: "atlantic-money", recipientAmount: 17929.35, feeAmount: 3, rate: 1.195529,
      partial: true, missing: ["Account verification eligibility and optional express delivery fee."],
    })).toBe(true);

    // Wise live public quote on AED -> PHP -> complete!
    expect(isActionableCompleteQuote({
      basis: "live_public", providerSlug: "wise", recipientAmount: 86675.39, feeAmount: 34.38, rate: 17.4551,
      partial: true, missing: [],
    })).toBe(true);

    // Revolut FX-only converter omitting transfer fee -> stays incomplete!
    expect(isActionableCompleteQuote({
      basis: "live_public", providerSlug: "revolut", recipientAmount: 17741.94, feeAmount: 140, rate: 1.1939,
      partial: true, missing: ["Sender's plan, remaining FX allowance and EUR payout route"],
    })).toBe(false);

    // Al Ansari rate-only (missing transfer fee & VAT) -> stays incomplete!
    expect(isActionableCompleteQuote({
      basis: "live_public", providerSlug: "al-ansari-exchange", recipientAmount: 87200, feeAmount: null, rate: 17.452,
      partial: true, missing: ["Exact transfer fee and VAT"],
    })).toBe(false);

    // Airwallex FX reference missing regional local payout fee -> stays incomplete!
    expect(isActionableCompleteQuote({
      basis: "live_public", providerSlug: "airwallex", recipientAmount: 5491.77, feeAmount: 0, rate: 0.9153,
      partial: true, missing: ["Regional local payout fee (confirm in Airwallex account) and SWIFT charges if not using local rails"],
    })).toBe(false);

    // Partial published schedule (Xflow / HSBC / GCash) -> stays incomplete!
    expect(isActionableCompleteQuote({
      basis: "published", providerSlug: "xflow", recipientAmount: 463140, feeAmount: 20, rate: 93,
      partial: true, missing: ["Xflow live withdrawal FX rate"],
    })).toBe(false);
  });
});
