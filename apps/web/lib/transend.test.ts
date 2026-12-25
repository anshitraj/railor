import { expect, it } from "vitest";
import { parseBankSheet, parsePublicSheet, publishedBankRates, sheetBanks } from "./public-rate-sheets";
import { transendHome } from "./transend";

const bank = sheetBanks.find(b => b.slug === "transend")!;
const now = Date.parse("2026-02-17T05:20:00Z");
const example = [
  "Last Updated: 13:20, 17/02/2026", "",
  "| Country | Currency | Foreign Currency to SGD | SGD to Foreign Currency | Money Transfer |",
  "| --- | --- | --- | --- | --- |",
  "| | IDR | - | 1 SGD » 9,999 IDR | 1 SGD » 12,500 IDR 0.8 SGD » 10,000 IDR |",
  "| | PHP | - | 1 SGD » 13 PHP | 1 SGD » 20 PHP 0.05 SGD » 1 PHP |",
  "| | TWD | - | 1 SGD » 23 TWD | 1 SGD » 25 TWD 0.4 SGD » 10 TWD |",
  "| | INR | - | 1 SGD » 33 INR | 1 SGD » 80 INR 0.0125 SGD » 1 INR |",
  "| | MYR | - | 1 SGD » 21 MYR | - |",
].join("\n");

it("preserves only one-way remittance amounts with validated foreign currency lots", () => {
  const sheet = parsePublicSheet(bank, transendHome, example, now);
  expect(sheet).toEqual({ kind: "remittance-sheet", slug: "transend", date: "2026-02-17", time: "1:20 PM",
    perSgd: { IDR: 12500, PHP: 20, TWD: 25, INR: 80 } });
  expect(parseBankSheet(bank, transendHome, example, now)).toBeNull();
  expect(publishedBankRates(bank, transendHome, sheet, "IDR", "sell", now)).toMatchObject([
    { name: "Transend", rate: 1 / 12500, date: "2026-02-17", time: "1:20 PM", source: { url: transendHome } },
  ]);
  expect(publishedBankRates(bank, transendHome, sheet, "IDR", "buy", now)).toEqual([]);
  expect(publishedBankRates(bank, transendHome, sheet, "MYR", "sell", now)).toEqual([]);
  expect(publishedBankRates(bank, transendHome, sheet, "INR", "sell", now - 1)).toEqual([]);
  expect(publishedBankRates(bank, transendHome, sheet, "PHP", "sell", Date.parse("2026-02-20T16:00Z"))).toEqual([]);
  expect(publishedBankRates(bank, transendHome, { ...sheet, perSgd: { PHP: -2 } }, "PHP", "sell", now)).toEqual([]);
  expect(publishedBankRates(bank, transendHome, { ...sheet, perSgd: { USD: 10 } }, "USD", "sell", now)).toEqual([]);
});

it("rejects swapped or missing columns, wrong currency, doubled rows, unexpected lot sizes and incorrect reciprocals", () => {
  const replace = (a: string, b: string) => example.replace(a,b);
  for (const invalid of [example + "\n" + example, replace("Money Transfer", "Cash"), replace("0.8 SGD", "0.7 SGD"),
    replace("12,500", "12,50"), replace("10,000", "1,000"), replace("0.05 SGD » 1 PHP", "0.05 SGD » 1 EUR"),
    replace("IDR | -", "PHP | -"), replace("13:20", "25:00"), replace("13:20", "13:21"), replace("IDR 0.8", "GBP 0.8"),
    replace("1 SGD » 80", "2 SGD » 80"), replace("17/02", "30/02"), replace("17/02", "11/02"),
    replace("0.4 SGD » 10", "0.4 SGD » 1"), replace("20 PHP 0.05", "20 PHP -"), example.split("\n").slice(0,6).join("\n")]) {
      expect(parsePublicSheet(bank, transendHome, invalid, now)).toBeNull();
  }
  expect(parsePublicSheet(bank, transendHome + "other", example, now)).toBeNull();
  expect(parsePublicSheet(bank, transendHome, example.replace("13:20", "00:00"), now)?.time).toBe("12:00 AM");
});
