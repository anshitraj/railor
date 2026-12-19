import { describe, expect, it } from "vitest";
import {
  COUNTRY_SEO_PAGES,
  DEFAULT_ORIGIN_FOR_COUNTRY,
  buildCountrySeoPage,
  countrySeoByCode,
  countrySeoBySlug,
  defaultOriginForCountry,
} from "./country-seo";

describe("country SEO default origin currencies", () => {
  it("uses realistic top remittance origins for global corridors instead of hardcoding USD", () => {
    // Maghreb / Francophone Africa / Non-Euro Europe -> EUR
    expect(countrySeoBySlug("morocco")?.from).toBe("EUR");
    expect(countrySeoByCode("MA")).toMatchObject({ from: "EUR", currency: "MAD" });
    expect(countrySeoByCode("TN")?.from).toBe("EUR");
    expect(countrySeoByCode("DZ")?.from).toBe("EUR");
    expect(countrySeoByCode("SN")?.from).toBe("EUR");
    expect(countrySeoByCode("CI")?.from).toBe("EUR");
    expect(countrySeoByCode("PL")?.from).toBe("EUR");
    expect(countrySeoByCode("RO")?.from).toBe("EUR");
    expect(countrySeoByCode("TR")?.from).toBe("EUR");

    // Eurozone / Commonwealth Africa / South Asia UK diaspora / Oceania / US -> GBP
    expect(countrySeoBySlug("france")?.from).toBe("GBP");
    expect(countrySeoByCode("FR")).toMatchObject({ from: "GBP", currency: "EUR" });
    expect(countrySeoByCode("DE")?.from).toBe("GBP");
    expect(countrySeoByCode("HR")?.from).toBe("GBP");
    expect(countrySeoBySlug("nigeria")?.from).toBe("GBP");
    expect(countrySeoByCode("NG")).toMatchObject({ from: "GBP", currency: "NGN" });
    expect(countrySeoBySlug("pakistan")?.from).toBe("GBP");
    expect(countrySeoByCode("PK")).toMatchObject({ from: "GBP", currency: "PKR" });
    expect(countrySeoByCode("KE")?.from).toBe("GBP");
    expect(countrySeoByCode("GH")?.from).toBe("GBP");
    expect(countrySeoByCode("ZA")?.from).toBe("GBP");
    expect(countrySeoByCode("AU")?.from).toBe("GBP");
    expect(countrySeoByCode("US")).toMatchObject({ from: "GBP", currency: "USD" });

    // Southeast Asia Singapore-origin corridors -> SGD
    expect(countrySeoBySlug("indonesia")?.from).toBe("SGD");
    expect(countrySeoByCode("ID")).toMatchObject({ from: "SGD", currency: "IDR" });
    expect(countrySeoBySlug("malaysia")?.from).toBe("SGD");
    expect(countrySeoByCode("MY")).toMatchObject({ from: "SGD", currency: "MYR" });

    // GCC-funded corridors -> AED
    expect(countrySeoByCode("EG")?.from).toBe("AED");
    expect(countrySeoByCode("JO")?.from).toBe("AED");
    expect(countrySeoByCode("LB")?.from).toBe("AED");
    expect(countrySeoByCode("NP")?.from).toBe("AED");

    // India & Americas / APAC USD corridors stay USD
    expect(countrySeoBySlug("india")?.from).toBe("USD");
    expect(countrySeoByCode("IN")).toMatchObject({ from: "USD", currency: "INR" });
    expect(countrySeoByCode("PH")?.from).toBe("USD");
    expect(countrySeoByCode("MX")?.from).toBe("USD");
    expect(countrySeoByCode("BR")?.from).toBe("USD");
    expect(countrySeoByCode("CO")?.from).toBe("USD");
    expect(countrySeoByCode("GB")?.from).toBe("USD");
  });

  it("propagates the default origin into generated SEO titles, descriptions and compare links", () => {
    const morocco = buildCountrySeoPage(countrySeoByCode("MA")!);
    expect(morocco.title).toContain("EUR to MAD");
    expect(morocco.cta.href).toBe("/prices?from=EUR&to=MAD&amount=1000&destinationCountry=MA&direction=send");

    const nigeria = buildCountrySeoPage(countrySeoByCode("NG")!);
    expect(nigeria.title).toContain("GBP to NGN");
    expect(nigeria.cta.href).toBe("/prices?from=GBP&to=NGN&amount=1000&destinationCountry=NG&direction=send");

    const indonesia = buildCountrySeoPage(countrySeoByCode("ID")!);
    expect(indonesia.title).toContain("SGD to IDR");
    expect(indonesia.cta.href).toBe("/prices?from=SGD&to=IDR&amount=1000&destinationCountry=ID&direction=send");
  });

  it("explicitly maps all 109 countries with valid 3-letter origins and no Eurozone EUR->EUR self-pair", () => {
    expect(COUNTRY_SEO_PAGES.length).toBeGreaterThanOrEqual(109);
    for (const entry of COUNTRY_SEO_PAGES) {
      expect(Object.hasOwn(DEFAULT_ORIGIN_FOR_COUNTRY, entry.code), entry.code).toBe(true);
      expect(defaultOriginForCountry(entry.code)).toBe(entry.from);
      expect(/^[A-Z]{3}$/.test(entry.from), entry.code).toBe(true);
      if (entry.currency === "EUR") {
        expect(entry.from, entry.code).not.toBe("EUR");
      }
      const page = buildCountrySeoPage(entry);
      expect(page.title.length, entry.slug).toBeLessThanOrEqual(70);
      expect(page.description.length, entry.slug).toBeLessThanOrEqual(160);
    }
  });
});
