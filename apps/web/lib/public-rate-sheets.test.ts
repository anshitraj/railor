import { describe, expect, it } from "vitest";
import { currentBankDay, parseBankSheet, publishedNbpSheet, sheetBanks, verifiedBankRate } from "./public-rate-sheets";

const [nbp, bankcom, hnb, ntb, commercial, ndb, baroda] = sheetBanks;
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
const ph = text("## FOREX RATES", "### JANUARY 6, 2026 11:30 AM",
  "| FOREX | BUY | SELL |", "| --- | --- | --- |",
  rows((_, code) => "| " + code + (code === "SAR" ? " | 55 | - |" : " | 10 | 11 |")),
  "", "*Rates are indicative only", "### JANUARY 5, 2026 11:30 AM",
  "| FOREX | BUY | SELL |", "| USD | 4 | 5 |", "| SAR | 5 | 6 |");
const lkr = text("Last updated : 2026-01-06", "up to USD 1000 or its equivalent",
  "| Currency | Currency Code | Telegraphic Transfer Buying Rate (LKR) | Telegraphic Transfer Selling Rate (LKR) |",
  rows((name, code) => "| " + name + " | " + code + " | 9 | 10 |"));

describe("bank rate pages", () => {
  it("normalizes dirhams quoted in foreign units and checks the UAE timestamp and board", () => {
    const bank = sheetBanks.find(b => b.slug === "ruya")!;
    const page = text("## Today's FX Rates", "| Currency | Buy Rate (1 AED=) | Sell Rate (1 AED=) |", "| --- | --- |",
      ...["USD","EUR","GBP","INR"].map(c=>"| "+c+" Sample money | 0.5 | 0.4 |"),
      "Powered by Zand", "Rates are indicative and subject to change. Last updated: 6 Jan 2026, 10:55");
    const sheet = parseBankSheet(bank, bank.url, page, now);
    expect(sheet).toMatchObject({ date: "2026-01-06", time: "10:55 AM", rates: { INR: { buy: 2, sell: 2.5 } } });
    expect(verifiedBankRate(bank, bank.url, sheet, "INR", "sell", now)?.rate).toBe(2.5);
    expect(verifiedBankRate(bank, bank.url, sheet, "PHP", "buy", now)).toBeNull();
    expect(verifiedBankRate(bank, bank.url, sheet, "USD", "buy", now + 4*86400000)).toBeNull();
    for (const mutation of [page.replace("10:55","11:01"), page.replace("1 AED", "10 AED"), page.replace("Zand","Other"),
      page.replace("USD","JPY"), page.replace("INR","GBP"), page.replace("0.4","0.6"), page.replace("0.5","0"), page.replace("6 Jan","31 Feb")])
      expect(parseBankSheet(bank, bank.url, mutation, now)).toBeNull();
    expect(parseBankSheet(bank, bank.url, page.replace("10:55","13:12"), now + 4*3600000)?.time).toBe("1:12 PM");
  });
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
  it("uses the current peso table only, without backfilling missing amounts from older tables", () => {
    const sheet = parseBankSheet(bankcom, bankcom.url, ph, now);
    expect(sheet?.rates.EUR).toEqual({buy:10,sell:11});
    expect(sheet?.rates.SAR).toBeUndefined();
    expect(sheet?.time).toBe("11:30 AM");
    expect(parseBankSheet(bankcom, bankcom.url, ph.replace("JANUARY 5", "JANUARY 7"), now)).toBeNull();
    expect(parseBankSheet(bankcom, bankcom.url, ph.replace("*Rates are indicative only", ""), now)).toBeNull();
    expect(parseBankSheet(bankcom, bankcom.url, ph.replace("11:30 AM", "04:30 PM"), now)).toBeNull();
    expect(parseBankSheet(bankcom, bankcom.url, ph.replace("BUY | SELL","SELL | BUY"), now)).toBeNull();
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
    const a = text("Transactions above USD 5,000/-",
      "Rate: Rupees per unit of foreign currency as at 6 January 2026 10:56 AM",
      "| Exchange Rates | Bank Notes | | Demand Draft | | Telegraphic Transfers | | Import Bill Rates |",
      "| --- | --- | --- | --- | --- | --- | --- | --- |",
      "| | Buying Rate | Selling Rate | Buying Rate | Selling Rate | Buying Rate | Selling Rate | |",
      rows((_, code) => "| "+code+" | 1 | 2 | 3 | 4 | 8 | 9 | 50 |"));
    expect(parseBankSheet(ntb,ntb.url,a,now)?.rates.GBP).toEqual({buy:8,sell:9});
    expect(parseBankSheet(ntb,ntb.url,a.replace("Telegraphic Transfers","Cash"),now)).toBeNull();
    const other = text("| Last Updated On: 2026-01-06 | | | | | | | |",
      "| Currency | Code | Currency Buying Rate | Currency Selling Rate | Demand Draft Buying Rate | Demand Draft Selling Rate | Telegraphic Transfer Buying Rate | Telegraphic Transfer Selling Rate |",
      rows((name, code) => "| "+name+" | "+code+" | 1 | 2 | 3 | 4 | 8 | 9 |"));
    expect(parseBankSheet(ndb,ndb.url,other,now)?.rates.GBP).toEqual({buy:8,sell:9});
    expect(parseBankSheet(ndb,ndb.url,other.replace("Telegraphic Transfer","Cash"),now)).toBeNull();
    const b = text("| Exchange Rates | Rate: Rupees per unit of foreign currency as at 2026-01-06 | | | | | |",
      "| | Currency | | Cheques | | Telegraphic Transfers | |",
      "| | Buying Rate | Selling Rate | Buying Rate | Selling Rate | Buying Rate | Selling Rate |",
      rows((name) => "| "+name+" | 1 | 2 | 3 | 4 | 8 | 9 |"),
      "", "small value transactions", "| EURO | 1 | 2 | 3 | 4 | 20 | 21 |");
    expect(parseBankSheet(commercial,commercial.url,b,now)?.rates.USD).toEqual({buy:8,sell:9});
    expect(parseBankSheet(commercial,commercial.url,b.replace("Telegraphic Transfers","Draft"),now)).toBeNull();
  });
  it("keeps TT sell and buy separate and requires the published yen unit", () => {
    const card = text("Rates quoted per one unit of foreign currency except for JPY which is quoted for 100 units.",
      "Card Rates at 10:30 AM 06.01.2026", "| Currency | TTSell | BillSell | TTBuy | BillBuy | TCBuy | TCSell | CNBuy | CNSell |",
      rows((_,code) => "| "+code+" | 110 | 2 | 105 | 3 | 4 | 5 | 6 | 7 |"),
      "| JPY | 82 | 2 | 80 | 3 | 4 | 5 | 6 | 7 |");
    const sheet = parseBankSheet(baroda,baroda.url,card,now);
    expect(sheet?.rates.SAR).toEqual({buy:105,sell:110});
    expect(sheet?.rates.JPY).toEqual({buy:0.8,sell:0.82});
    for (const bad of [card.replace("100 units","10 units"),card.replace("TTSell","BillSell"),card.replace("10:30 AM","10:30 PM")]) {
      expect(parseBankSheet(baroda,baroda.url,bad,now)).toBeNull();
    }
  });
});
