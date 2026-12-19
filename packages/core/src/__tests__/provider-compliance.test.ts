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

  it("covers all 27 EU member states under EU PSD2", () => {
    const eu27 = [
      "AT", "BE", "BG", "CY", "CZ", "DE", "DK", "EE", "ES",
      "FI", "FR", "GR", "HR", "HU", "IE", "IT", "LT", "LU",
      "LV", "MT", "NL", "PL", "PT", "RO", "SE", "SI", "SK",
    ];
    expect(eu27).toHaveLength(27);
    const euRule = PROVIDER_COMPLIANCE_RULES.find((r) => r.slug === "wise" && r.label === "EU PSD2");
    expect(euRule?.countries).toBeDefined();
    expect(new Set(euRule!.countries)).toEqual(new Set(eu27));

    for (const country of ["PL", "SE", "RO", "GR", "FI", "CZ", "HU", "BG", "HR", "SK", "SI", "EE", "LV", "CY", "MT", "DK"]) {
      const badge = complianceFor("wise", { destinationCountry: country });
      expect(badge?.status, country).toBe("compliant");
      expect(badge?.label, country).toBe("EU PSD2");
      expect(badge?.sourceUrl, country).toBe("https://euclid.eba.europa.eu/");
    }
  });

  it("returns verified regulated badges with official URLs for global non-India corridors", () => {
    const corridorCases: Array<[
      string,
      { from: string; to: string; sourceCountry: string; destinationCountry: string },
      string,
      string,
    ]> = [
      // EU -> Morocco (Bank Al-Maghrib)
      ["attijariwafa-bank", { from: "EUR", to: "MAD", sourceCountry: "FR", destinationCountry: "MA" }, "BAM licensed", "https://www.bkam.ma/"],
      ["wafacash", { from: "EUR", to: "MAD", sourceCountry: "FR", destinationCountry: "MA" }, "BAM licensed", "https://www.bkam.ma/"],
      ["cash-plus-ma", { from: "EUR", to: "MAD", sourceCountry: "ES", destinationCountry: "MA" }, "BAM licensed", "https://www.bkam.ma/"],
      ["remitly", { from: "EUR", to: "MAD", sourceCountry: "FR", destinationCountry: "MA" }, "BAM licensed", "https://www.bkam.ma/"],
      // US -> Brazil (Banco Central do Brasil)
      ["remessa-online", { from: "USD", to: "BRL", sourceCountry: "US", destinationCountry: "BR" }, "BCB regulated", "https://www.bcb.gov.br/"],
      ["husky", { from: "USD", to: "BRL", sourceCountry: "US", destinationCountry: "BR" }, "BCB regulated", "https://www.bcb.gov.br/"],
      ["nomad", { from: "USD", to: "BRL", sourceCountry: "US", destinationCountry: "BR" }, "BCB regulated", "https://www.bcb.gov.br/"],
      // GB -> Kenya & South Africa & Ghana
      ["mpesa-global", { from: "GBP", to: "KES", sourceCountry: "GB", destinationCountry: "KE" }, "CBK licensed", "https://www.centralbank.go.ke/"],
      ["nala", { from: "GBP", to: "KES", sourceCountry: "GB", destinationCountry: "KE" }, "CBK licensed", "https://www.centralbank.go.ke/"],
      ["shyft", { from: "GBP", to: "ZAR", sourceCountry: "GB", destinationCountry: "ZA" }, "SARB ADLA", "https://www.resbank.co.za/"],
      ["futureforex", { from: "GBP", to: "ZAR", sourceCountry: "GB", destinationCountry: "ZA" }, "SARB ADLA", "https://www.resbank.co.za/"],
      ["valr", { from: "GBP", to: "ZAR", sourceCountry: "GB", destinationCountry: "ZA" }, "FSCA CASP", "https://www.fsca.co.za/"],
      ["sendwave", { from: "GBP", to: "GHS", sourceCountry: "GB", destinationCountry: "GH" }, "BoG authorised", "https://www.bog.gov.gh/"],
      // US -> Colombia & Thailand
      ["global66", { from: "USD", to: "COP", sourceCountry: "US", destinationCountry: "CO" }, "SFC supervised", "https://www.superfinanciera.gov.co/"],
      ["kbank-th", { from: "USD", to: "THB", sourceCountry: "US", destinationCountry: "TH" }, "BOT licensed", "https://www.bot.or.th/"],
      ["deemoney", { from: "USD", to: "THB", sourceCountry: "US", destinationCountry: "TH" }, "BOT licensed", "https://www.bot.or.th/"],
      ["bitkub", { from: "USD", to: "THB", sourceCountry: "US", destinationCountry: "TH" }, "SEC Thailand", "https://www.sec.or.th/"],
      // SA -> PK (SAMA + SBP/PRI)
      ["stc-bank", { from: "SAR", to: "PKR", sourceCountry: "SA", destinationCountry: "PK" }, "SAMA licensed", "https://www.sama.gov.sa/"],
      ["enjaz", { from: "SAR", to: "PKR", sourceCountry: "SA", destinationCountry: "PK" }, "SAMA licensed", "https://www.sama.gov.sa/"],
      ["urpay", { from: "SAR", to: "PKR", sourceCountry: "SA", destinationCountry: "PK" }, "SAMA licensed", "https://www.sama.gov.sa/"],
      ["sadapay", { from: "SAR", to: "PKR", sourceCountry: "SA", destinationCountry: "PK" }, "SBP / PRI", "https://www.pri.gov.pk/"],
      // JP -> PH (FSA Japan + BSP)
      ["sbi-remit", { from: "JPY", to: "PHP", sourceCountry: "JP", destinationCountry: "PH" }, "FSA Japan", "https://www.fsa.go.jp/en/"],
      ["kyodai-remittance", { from: "JPY", to: "PHP", sourceCountry: "JP", destinationCountry: "PH" }, "FSA Japan", "https://www.fsa.go.jp/en/"],
      ["gcash", { from: "JPY", to: "PHP", sourceCountry: "JP", destinationCountry: "PH" }, "BSP licensed", "https://www.bsp.gov.ph/"],
      // KR -> VN (MOEF / FSS)
      ["sentbe", { from: "KRW", to: "VND", sourceCountry: "KR", destinationCountry: "VN" }, "MOEF licensed", "https://www.bok.or.kr/eng/main/main.do"],
      ["hanpass", { from: "KRW", to: "VND", sourceCountry: "KR", destinationCountry: "VN" }, "MOEF licensed", "https://www.bok.or.kr/eng/main/main.do"],
      ["wirebarley", { from: "KRW", to: "VND", sourceCountry: "KR", destinationCountry: "VN" }, "MOEF licensed", "https://www.bok.or.kr/eng/main/main.do"],
      // MY -> ID (BNM + Bank Indonesia)
      ["merchantrade", { from: "MYR", to: "IDR", sourceCountry: "MY", destinationCountry: "ID" }, "BNM licensed", "https://www.bnm.gov.my/"],
      ["maybank", { from: "MYR", to: "IDR", sourceCountry: "MY", destinationCountry: "ID" }, "BNM licensed", "https://www.bnm.gov.my/"],
      ["flip", { from: "MYR", to: "IDR", sourceCountry: "MY", destinationCountry: "ID" }, "BI licensed", "https://www.bi.go.id/"],
      ["topremit", { from: "MYR", to: "IDR", sourceCountry: "MY", destinationCountry: "ID" }, "BI licensed", "https://www.bi.go.id/"],
    ];

    for (const [slug, route, expectedLabel, expectedUrl] of corridorCases) {
      const badge = complianceFor(slug, route);
      const id = `${slug} ${route.sourceCountry}->${route.destinationCountry}`;
      expect(badge, id).not.toBeNull();
      expect(badge?.status, id).toBe("compliant");
      expect(badge?.label, id).toBe(expectedLabel);
      expect(badge?.sourceUrl, id).toBe(expectedUrl);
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
