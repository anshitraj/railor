import { describe, expect, it } from "vitest";
import { currentBankDay, parseBankSheet, publishedNbpSheet, sheetBanks, verifiedBankRate } from "./public-rate-sheets";

const [nbp, metro, hnb, seylan, commercial] = sheetBanks;
const now = Date.parse("2026-01-06T07:00:00Z");
const index = "| NBP Rate Sheet 6 Jan 2026 | View Now |";
const pdf = "https://www.nbp.com.pk/RateSheetFiles/NBP-RateSheet-06-01-2026.pdf";
const currencies = [["US DOLLARS","USD"],["EURO","EUR"],["STERLING POUNDS","GBP"],["TEST","SAR"]];
const rows = (row: (name: string, code: string) => string) => currencies.map(([name,code])=>row(name!,code!)).join("\n");
const text = (...parts:string[]) => parts.join("\n");

const pak = text("FX RATES SHEET", "Tuesday, 6 January 2026",
  "| Currency | Symbol | TT Selling | TT Buying | Currency |",
  rows((name, code) => "| " + name + " | " + code + " | 8.2 | 8 | CAD |"),
  "| TEST* | INR | 8.2 | 8 | USD |",
  "", "Above rates are not valid for transactions above USD 5,000 or equivalent amount",
  "| Cash | SAR | 16 | 15 | USD |");
const ph = text("Indicative Foreign Exchange (Forex) Rates as of January 6, 2026 11:30 AM.",
  "| Currency | BUYING - Notes | BUYING - Draft | BUYING - TT/EB | SELLING - DD/TT/IB |",
  "| --- | --- | --- | --- | --- |",
  rows((name, code) => "| " + (code === "EUR" ? "Euro (EU)" : name + " (" + code + ")") +
    (code === "SAR" ? " | 55 | - | - | - |" : " | 4 | 6 | 10 | 11 |")));
const lkr = text("Last updated : 2026-01-06", "up to USD 1000 or its equivalent",
  "| Currency | Currency Code | Telegraphic Transfer Buying Rate (LKR) | Telegraphic Transfer Selling Rate (LKR) |",
  rows((name, code) => "| " + name + " | " + code + " | 9 | 10 |"));

describe("bank rate pages", () => {
  it("derives the PDF path solely from a current calendar date", () => {
    expect(publishedNbpSheet(index + "\nhttps://elsewhere.invalid/something", now)).toBe(pdf);
    for (const bad of [index.replace("6 Jan", "9 Jan"), index.replace("6 Jan", "1 Jan"),
      index.replace("6 Jan", "31 Feb"), index.replace("View Now", "http://untrusted.invalid")]) {
      expect(publishedNbpSheet(bad, now)).toBeNull();
    }
    expect(parseBankSheet(nbp, pdf.replace("06-", "05-"), pak, now)).toBeNull();
    expect(parseBankSheet(nbp, pdf, pak.replace("5,000", "7,000"), now)).toBeNull();
  });
  it("distinguishes NBP TT selling, TT buying, starred exclusions and the separate cash table", () => {
    const result = parseBankSheet(nbp, pdf, pak, now);
    expect(result?.rates.SAR).toEqual({buy:8,sell:8.2});
    expect(result?.rates.INR).toBeUndefined();
    expect(verifiedBankRate(nbp,pdf,result,"SAR","sell",now)?.rate).toBe(8.2);
    expect(verifiedBankRate(nbp,pdf,result,"SAR","buy",now)?.rate).toBe(8);
    for (const [link, t] of [["https://elsewhere.invalid/file.pdf",now],[pdf,now+4*86400000]] as const) {
      expect(verifiedBankRate(nbp, link, result, "USD", "buy", t)).toBeNull();
    }
  });
  it("never substitutes a draft or note price for a transfer", () => {
    const sheet = parseBankSheet(metro, metro.url, ph, now);
    expect(sheet?.rates.EUR).toEqual({buy:10,sell:11});
    expect(sheet?.rates.SAR).toBeUndefined();
    expect(sheet?.time).toBe("11:30 AM");
    expect(parseBankSheet(metro, metro.url, ph.replace("11:30 AM", "04:30 PM"), now)).toBeNull();
    expect(parseBankSheet(metro, metro.url, ph.replace("BUYING - TT/EB","BUYING - Notes"), now)).toBeNull();
  });
  it("validates freshness at the bank's local date rollover and rejects ambiguous input", () => {
    expect(currentBankDay("2026-01-06","LKR",Date.parse("2026-01-05T18:29:59Z"))).toBe(false);
    expect(currentBankDay("2026-01-06","LKR",Date.parse("2026-01-05T18:30:00Z"))).toBe(true);
    expect(currentBankDay("2026-01-06","PHP",now,"13:32 PM")).toBe(false);
    expect(currentBankDay("2026-02-29","PKR",now)).toBe(false);
    expect(parseBankSheet(hnb, hnb.url, lkr, now)?.rates.GBP).toEqual({buy:9,sell:10});
    for (const item of [lkr+"\n"+lkr,lkr.replace("GBP","EUR"),lkr.replace("9 | 10","11 | 10"),
      lkr.replace("9 | 10","0 | 10"),lkr.replace("9 | 10","9.9% | 10"),
      lkr.replace("Currency Code","Currency"),lkr.replace("2026-01-06","2026-01-02")]) {
      expect(parseBankSheet(hnb, hnb.url, item, now)).toBeNull();
    }
  });
  it("uses only the telegraphic columns for each layout and stops before the next table", () => {
    const a = text("Rates are for transactions below USD 5,000/-", "All selling rates applicable for USD 1,000/-",
      "Rates : Sri Lanka Rupees per 1 unit of Foreign currency as at: 6 Jan 2026 - 10:56AM",
      "| | | Currency Notes | | Traveller's Cheques/Drafts | | Telegraphic Transfers | | Import Bills |",
      "| --- | --- | --- | --- | --- | --- | --- | --- | --- |",
      "| Type of Currency | Short Code | Buying | Selling | Buying | Selling | Buying | Selling | Selling |",
      rows((name, code) => "| "+name+" | "+code+" | 1 | 2 | 3 | 4 | 8 | 9 | 50 |"));
    expect(parseBankSheet(seylan,seylan.url,a,now)?.rates.GBP).toEqual({buy:8,sell:9});
    expect(parseBankSheet(seylan,seylan.url,a.replace("Telegraphic Transfers","Cash"),now)).toBeNull();
    const b = text("| Exchange Rates | Rate: Rupees per unit of foreign currency as at 2026-01-06 | | | | | |",
      "| | Currency | | Cheques | | Telegraphic Transfers | |",
      "| | Buying Rate | Selling Rate | Buying Rate | Selling Rate | Buying Rate | Selling Rate |",
      rows((name) => "| "+name+" | 1 | 2 | 3 | 4 | 8 | 9 |"),
      "", "small value transactions", "| EURO | 1 | 2 | 3 | 4 | 20 | 21 |");
    expect(parseBankSheet(commercial,commercial.url,b,now)?.rates.USD).toEqual({buy:8,sell:9});
    expect(parseBankSheet(commercial,commercial.url,b.replace("Telegraphic Transfers","Draft"),now)).toBeNull();
  });
});
