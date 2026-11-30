import { describe, expect, it } from "vitest";
import { groupLines, itemsToTable, lineCells, type PdfItem } from "./pdf-table";

/** A word at x on the line at y, about one character per 5 units. */
const word = (str: string, x: number, y: number): PdfItem => ({ str, x, y, w: str.length * 5, h: 9 });

describe("reading a PDF statement", () => {
  it("joins words on one baseline into cells, splitting at column gaps", () => {
    const lines = groupLines([word("NEFT", 100, 500), word("CR", 123, 500.6), word("1,000.00", 300, 499.4), word("Date", 20, 520)]);
    expect(lines.map((line) => line.map((item) => item.str))).toEqual([["Date"], ["NEFT", "CR", "1,000.00"]]);
    expect(lineCells(lines[1]!).map((cell) => cell.text)).toEqual(["NEFT CR", "1,000.00"]);
  });

  it("aligns rows under the header, continues wrapped narrations and skips repeated headers and page numbers", () => {
    const header = (y: number) => [word("Date", 20, y), word("Narration", 100, y), word("Withdrawal", 300, y), word("Deposit", 380, y), word("Balance", 460, y)];
    const page1 = [
      word("Statement of account", 20, 760),
      ...header(700),
      word("03/11/26", 20, 680), word("NEFT CR/UTR8841/INV-2041", 100, 680), word("158,210.40", 380, 680), word("200,000.00", 460, 680),
      word("CLIENT PAYMENT", 100, 668),
      word("04/11/26", 20, 650), word("ATM WDL", 100, 650), word("2,000.00", 300, 650), word("198,000.00", 460, 650),
      word("Page 1 of 2", 250, 40),
    ];
    const page2 = [
      ...header(700),
      word("05/11/26", 20, 680), word("INWARD REMIT INV-2044", 100, 680), word("276,540.00", 380, 680), word("474,540.00", 460, 680),
    ];
    const { table, headerFound } = itemsToTable([page1, page2]);
    expect(headerFound).toBe(true);
    expect(table[0]).toEqual(["Date", "Narration", "Withdrawal", "Deposit", "Balance"]);
    expect(table.slice(1)).toEqual([
      ["03/11/26", "NEFT CR/UTR8841/INV-2041 CLIENT PAYMENT", "", "158,210.40", "200,000.00"],
      ["04/11/26", "ATM WDL", "2,000.00", "", "198,000.00"],
      ["05/11/26", "INWARD REMIT INV-2044", "", "276,540.00", "474,540.00"],
    ]);
  });

  it("keeps rows with money when no header is found, for the review step to name", () => {
    const { table, headerFound } = itemsToTable([[word("INV-1", 20, 700), word("500.00", 200, 700), word("Thanks for your business", 20, 600)]]);
    expect(headerFound).toBe(false);
    expect(table).toEqual([["Column 1", "Column 2"], ["INV-1", "500.00"]]);
  });
});
