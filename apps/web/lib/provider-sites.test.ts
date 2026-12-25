import { describe, expect, it } from "vitest";
import { providerLink, providerSite } from "./provider-sites";

const transfer = { from: "USD", to: "EUR", amount: 1000 };

describe("what a provider link carries", () => {
  it.each([
    ["alaan", "AED", "INR", "https://www.alaan.com/fx-calculator/aed-to-inr"],
    ["orbitremit", "AUD", "USD", "https://www.orbitremit.com/usa"],
  ])("links only reviewed %s destinations without promising an amount", (slug, from, to, href) => {
    expect(providerLink(slug, { from, to, amount: 300 })).toEqual({ href, carries: "corridor" });
    for (const q of [{ from: to, to: from }, { from, to: "XYZ" }]) {
      expect(providerLink(slug, { ...q, amount: 300 })).toEqual({ href: providerSite(slug), carries: "home" });
    }
  });

  it("links only reviewed UK markets to the local GlobalWebPay bank page", () => {
    expect(providerLink("globalwebpay", { ...transfer, from: "GBP" })).toEqual({
      href: "https://www.globalwebpay.com/germany", carries: "corridor" });
    for (const q of [transfer, { ...transfer, from: "GBP", to: "PKR" }])
      expect(providerLink("globalwebpay", q)).toEqual({ href: "https://www.globalwebpay.com", carries: "home" });
  });

  it.each([
    ["onepip", "https://onepip.net/business/sg/en/"],
    ["maribank", "https://www.maribank.sg/product/mari-business-account/business-remittance"],
  ])("links %s to Singapore business payments without suggesting a locked quote", (slug, href) => {
    expect(providerLink(slug, { from: "SGD", to: "INR", amount: 1000 })).toEqual({ href, carries: "home" });
  });

  it("opens Wise's converter on the pair and amount", () => {
    expect(providerLink("wise", transfer)).toEqual({ href: "https://wise.com/gb/currency-converter/usd-to-eur-rate?amount=1000", carries: "amount" });
    expect(providerLink("market:wise", { ...transfer, amount: 0 })).toEqual({ href: "https://wise.com/gb/currency-converter/usd-to-eur-rate", carries: "corridor" });
  });

  it("opens Xe's converter on the pair and amount", () => {
    expect(providerLink("xe", { from: "gbp", to: "inr", amount: 2500.5 })).toEqual({ href: "https://www.xe.com/currencyconverter/convert/?Amount=2500.5&From=GBP&To=INR", carries: "amount" });
    expect(providerLink("xe", { ...transfer, amount: 0 })).toEqual({ href: "https://www.xe.com", carries: "home" });
  });

  it("opens the route where the provider's page was checked, and the homepage otherwise, saying which", () => {
    expect(providerLink("remitly", { from: "USD", to: "INR", amount: 500 })).toMatchObject({ carries: "corridor" });
    expect(providerLink("remitly", transfer)).toEqual({ href: "https://www.remitly.com", carries: "home" });
    expect(providerLink("western-union", transfer)).toMatchObject({ carries: "home" });
    expect(providerLink("not-a-provider", transfer)).toBeNull();
    expect(providerSite("market:xe")).toBe("https://www.xe.com");
  });

  it("resolves all provider aliases and aligned homepages in both providerSite and providerLink", () => {
    const aliases: Array<[string, string]> = [
      ["worldremit", "https://www.worldremit.com"],
      ["market:worldremit", "https://www.worldremit.com"],
      ["xoom-paypal", "https://www.xoom.com"],
      ["morse", "https://morsemoney.com"],
      ["dolarapp", "https://www.arqfinance.com"],
      ["geegpay", "https://raenest.com"],
      ["vault", "https://www.venn.ca"],
      ["stcpay", "https://stcbank.com.sa"],
      ["vance", "https://www.aspora.com"],
      ["vertofx", "https://www.vertofx.com"],
      ["wise-business", "https://wise.com"],
    ];
    for (const [slug, expected] of aliases) {
      expect(providerSite(slug)).toBe(expected);
      expect(providerLink(slug, transfer)?.href).toContain(expected);
    }
    expect(providerLink("wise-business", transfer)).toEqual({
      href: "https://wise.com/gb/currency-converter/usd-to-eur-rate?amount=1000",
      carries: "amount",
    });
    expect(providerLink("xoom-paypal", { from: "USD", to: "INR", amount: 500 })).toEqual({
      href: "https://www.xoom.com/india/send-money",
      carries: "corridor",
    });
    expect(providerSite("bfc-pay")).toBe("https://www.bfc.com.bh");
    expect(providerSite("boss-money")).toBe("https://www.bossmoney.com");
    expect(providerSite("hubpay")).toBe("https://www.hubpay.ae");
    expect(providerSite("verto")).toBe("https://www.vertofx.com");
  });
});
