import { describe, expect, it } from "vitest";
import { complianceAlertsFor, complianceFor, PROVIDER_COMPLIANCE_RULES } from "../public-pricing/provider-compliance.js";

describe("provider compliance & enforcement alerts", () => {
  it("flags Aspora, Vance alias, Dodo Payments, Mudrex and Saber with an ED / FEMA alert on India routes", () => {
    for (const slug of ["aspora", "vance", "market:aspora", "dodo-payments", "mudrex", "saber-money"]) {
      const badge = complianceFor(slug, { from: "USD", to: "INR" });
      expect(badge, slug).not.toBeNull();
      expect(badge?.status, slug).toBe("alert");
      // An ongoing investigation is labelled as one, not as a finding.
      expect(badge?.label, slug).toBe(slug.includes("aspora") || slug === "vance" ? "Under ED investigation" : "FEMA not compliant");
      expect(badge?.detail.length, slug).toBeGreaterThan(40);
    }
    const stablecoinMudrex = complianceFor("mudrex", { from: "USDT", to: "INR" });
    expect(stablecoinMudrex?.status).toBe("alert");
    expect(stablecoinMudrex?.label).toBe("FEMA not compliant");
  });

  it("scopes regulatory alerts strictly to affected corridors", () => {
    expect(complianceFor("aspora", { from: "USD", to: "EUR" })).toBeNull();
    expect(complianceAlertsFor("dodo-payments", { from: "USD", to: "EUR" })).toHaveLength(0);
    expect(complianceFor("bybit", { from: "USD", to: "INR" })?.status).toBe("alert");
    expect(complianceFor("bybit", { from: "USDT", to: "EUR" })).toBeNull();

    const binanceNg = complianceFor("binance", { from: "USDT", to: "NGN" });
    expect(binanceNg?.status).toBe("alert");
    expect(binanceNg?.label).toBe("CBN / SEC alert");

    const binanceIn = complianceFor("binance", { from: "USDT", to: "INR" });
    expect(binanceIn?.status).toBe("compliant");
    expect(binanceIn?.label).toBe("FIU-IND registered");

    for (const slug of ["conotoxia", "cinkciarz"]) {
      const knf = complianceFor(slug, { from: "EUR", to: "PLN", destinationCountry: "PL" });
      expect(knf?.status, slug).toBe("alert");
      expect(knf?.label, slug).toBe("KNF license revoked");
    }
  });

  it("marks RBI PA-CB, AD-I banks and banking-rail India partners as FEMA compliant", () => {
    for (const slug of [
      "skydo", "cashfree", "razorpay", "payglocal", "briskpe", "eximpe",
      "wise", "remitly", "hdfc-bank", "western-union", "paypal", "payoneer", "xflow",
    ]) {
      const badge = complianceFor(slug, { from: "USD", to: "INR" });
      expect(badge?.status, slug).toBe("compliant");
      expect(badge?.label, slug).toBe("FEMA compliant");
    }
  });

  it("covers 20+ country regulatory frameworks globally", () => {
    const cases: Array<[string, { from: string; to: string }, string]> = [
      ["wise", { from: "USD", to: "GBP" }, "FCA regulated"],
      ["wise", { from: "EUR", to: "USD" }, "FinCEN MSB"],
      ["interactive-brokers", { from: "USD", to: "EUR" }, "EU PSD2"],
      ["dbs-remit", { from: "SGD", to: "USD" }, "MAS licensed"],
      ["maybank", { from: "MYR", to: "USD" }, "BNM licensed"],
      ["lemfi", { from: "GBP", to: "NGN" }, "CBN IMTO"],
      ["al-ansari-exchange", { from: "AED", to: "USD" }, "CBUAE licensed"],
      ["cibc-global-money", { from: "GBP", to: "CAD" }, "FINTRAC MSB"],
      ["commbank", { from: "GBP", to: "AUD" }, "AUSTRAC / ASIC"],
      ["remessa-online", { from: "USD", to: "BRL" }, "BCB regulated"],
      ["gcash", { from: "USD", to: "PHP" }, "BSP licensed"],
      ["mpesa-global", { from: "GBP", to: "KES" }, "CBK licensed"],
      ["shyft", { from: "USD", to: "ZAR" }, "SARB ADLA"],
      ["stc-bank", { from: "USD", to: "SAR" }, "SAMA licensed"],
      ["bkash", { from: "GBP", to: "BDT" }, "BB licensed"],
      ["easypaisa", { from: "USD", to: "PKR" }, "SBP / PRI"],
    ];

    for (const [slug, route, expected] of cases) {
      const badge = complianceFor(slug, route);
      expect(badge?.status, `${slug} ${route.from}->${route.to}`).toBe("compliant");
      expect(badge?.label, `${slug} ${route.from}->${route.to}`).toBe(expected);
    }
  });

  it("ensures every compliance rule uses an https source URL and complete metadata", () => {
    expect(PROVIDER_COMPLIANCE_RULES.length).toBeGreaterThan(200);
    for (const rule of PROVIDER_COMPLIANCE_RULES) {
      expect(rule.sourceUrl.startsWith("https://"), `${rule.slug} (${rule.regime})`).toBe(true);
      expect(rule.label.trim().length, `${rule.slug} label`).toBeGreaterThan(2);
      expect(rule.title.trim().length, `${rule.slug} title`).toBeGreaterThan(5);
      expect(rule.detail.trim().length, `${rule.slug} detail`).toBeGreaterThan(20);
      expect(/^\d{4}-\d{2}-\d{2}$/.test(rule.updatedAt), `${rule.slug} updatedAt`).toBe(true);
    }
  });
});
