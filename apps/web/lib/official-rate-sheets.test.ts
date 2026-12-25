import { describe, expect, it } from "vitest";
import { parseBankSheet, publishedBankRates, sheetBanks, verifiedBankRate } from "./public-rate-sheets";

const now = Date.parse("2026-02-17T19:00:00Z");
const gh = sheetBanks.find(s => s.base === "GHS")!;
const usd = sheetBanks.find(s => s.slug === "bcrd-transfer-usd")!;
const eur = sheetBanks.find(s => s.slug === "bcrd-transfer-eur")!;

// All dates, values, movements and historical context below are synthetic.
const board = [
  "| | Currency | Currency Pair | Buying | Selling | Mid Rate |",
  "| --- | --- | --- | --- | --- | --- |",
  "| Date | Currency | Currency Pair | Buying | Selling | Mid Rate |",
  ...["USDGHS", "EURGHS", "GBPGHS", "GHSNGN", "GHSGMD", "GHSXOF", "GHSSLL", "WAUGHS"].map(pair =>
    "| 17 Feb 2026 | Example | " + pair + " | 8 | 10 | 9 |"),
].join("\n");
const survey = [
  "### Cotizaciones del mercado cambiario el 17 de febrero del 2026 Tasas de Compra y Venta por Transferencias del Dólar",
  "## Entidades Financieras", "99.20", "Fecha",
  "Compra Venta Tasa Apreciación / Depreciación % 1 Tasa Apreciación / Depreciación % 1",
  "| 17/02/26 | 40.2500 | - | 42.7500 | - |",
  "| --- | --- | --- | --- | --- |",
  "| 16/02/26 | 39 | 1.00% | 41 | 0.40% |",
  "| Agentes de Remesas y Cambio Fecha | Compra Tasa | Apreciación / Depreciación % | Venta Tasa 1 Depreciación % | Apreciación / 1 |",
  "| 17/02/26 | 43.0000 | - | 45.0000 | - |",
  "| 16/02/26 | 42 | 1.00% | 44 | 0.40% |",
].join("\n");

describe("Ghana interbank series", () => {
  it("requires a dated table and preserves both sides when the base currency changes", () => {
    const sheet = parseBankSheet(gh, gh.url, board, now);
    expect(Object.keys(sheet!.rates)).toEqual(["USD", "EUR", "GBP", "NGN", "GMD", "XOF"]);
    expect(sheet?.rates.USD).toEqual({ buy: 8, sell: 10 });
    expect(sheet?.rates.NGN).toEqual({ buy: 0.1, sell: 0.125 });
    expect(publishedBankRates(gh, gh.url, sheet, "GBP", "sell", now)[0]).toMatchObject({
      rate: 10, date: "2026-02-17", source: { url: gh.url, label: "Bank of Ghana" },
    });
    expect(verifiedBankRate(gh, gh.url, sheet, "USD", "buy", Date.parse("2026-02-21T00:00Z"))).toBeNull();
    expect(verifiedBankRate(gh, gh.url, { ...sheet, rates: { SLL: { buy: 1, sell: 1 } } }, "SLL", "buy", now)).toBeNull();
  });
  it("rejects ambiguous units, mixed days, reversed columns and an invalid midpoint", () => {
    for (const text of [board + "\n" + board, board.replace("USDGHS", "GHSUSD"), board.replace("GHSNGN", "NGNGHS"),
      board.replace("USDGHS", "EURGHS"), board.replace("17 Feb", "16 Feb"), board.replace("Date |", "Edition |"),
      board.replace("8 | 10", "11 | 10"), board.replace("10 | 9", "10 | 11"), board.replace("10 | 9", "10 | -"),
      board.replaceAll("17 Feb", "18 Feb"), board.replaceAll("17 Feb", "13 Feb")]) {
      expect(parseBankSheet(gh, gh.url, text, now)).toBeNull();
    }
  });
});

describe("Dominican opening transfer survey", () => {
  it("keeps both groups and dates distinct from charts and percent changes", () => {
    const d = parseBankSheet(usd, usd.url, survey, now);
    expect(publishedBankRates(usd, usd.url, d, "USD", "buy", now)).toMatchObject([
      { name: "Financial institutions", rate: 40.25, date: "2026-02-17", source: { url: usd.url } },
      { name: "Remittance & FX agents", rate: 43, source: { label: "Banco Central RD", url: usd.url } },
    ]);
    const e = parseBankSheet(eur, eur.url, survey.replace("Dólar", "Euro"), now);
    expect(publishedBankRates(eur, eur.url, e, "EUR", "sell", now).map(r => r.rate)).toEqual([42.75, 45]);
    expect(publishedBankRates(usd, usd.url, d, "EUR", "buy", now)).toEqual([]);
    expect(publishedBankRates(eur, usd.url, e, "EUR", "buy", now)).toEqual([]);
    expect(publishedBankRates(usd, usd.url, { ...d, agencies: {} }, "USD", "buy", now)).toEqual([]);
    expect(publishedBankRates(usd, usd.url, { ...d, agencies: { USD: { buy: 35, sell: 30 } } }, "USD", "buy", now)).toEqual([]);
  });
  it("rejects checks, cash, other currencies, duplicate dates and partial surveys", () => {
    for (const text of [survey.replace("Transferencias", "Cheques"), survey.replace("Transferencias", "Efectivo"),
      survey.replace("Dólar", "Euro"), survey.replace("17 de febrero", "16 de febrero"), survey.replace("17/02/26", "16/02/26"),
      survey.replace("16/02/26", "17/02/26"), survey.replace("40.2500", "49.00"), survey.replace("43.0000", "12%"),
      survey.replace("43.0000 | -", "43.0000 | 4.5%"), survey.replace("Compra Venta", "Venta Compra"),
      survey.replace("Compra Tasa", "Venta Tasa"), survey.replace("Agentes", "Otros"), survey + "\n" + survey]) {
      expect(parseBankSheet(usd, usd.url, text, now)).toBeNull();
    }
    expect(parseBankSheet(usd, eur.url, survey, now)).toBeNull();
    expect(parseBankSheet(usd, usd.url, survey, Date.parse("2026-02-17T03:59Z"))).toBeNull();
    expect(parseBankSheet(usd, usd.url, survey, Date.parse("2026-02-21T04:00Z"))).toBeNull();
  });
});
