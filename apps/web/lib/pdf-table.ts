import type { Table } from "./spreadsheet";

/**
 * Turns a text PDF (a provider payout report or a bank statement) into a table,
 * in the browser. PDFs have no rows or columns, only words at positions, so:
 *
 *   1. words on the same baseline become a line;
 *   2. words close together on a line become a cell;
 *   3. the line that reads like a header ("Date", "Narration", "Credit"…) fixes the
 *      columns, and every later cell goes to the header column it sits under;
 *   4. a line with no date and no amount continues the row above (wrapped narrations);
 *   5. headers repeated on later pages, and "Page 2 of 5" lines, are dropped.
 *
 * It is a best effort: the review step lets people fix what a layout gets wrong.
 * Scanned PDFs have no text to read and are reported as such.
 */
export interface PdfItem { str: string; x: number; y: number; w: number; h: number }
export interface PdfCell { text: string; x0: number; x1: number }

export class PdfPasswordError extends Error {
  constructor(public reason: "required" | "incorrect") {
    super(reason === "required" ? "This PDF is password-protected." : "That password didn’t open the file.");
    this.name = "PdfPasswordError";
  }
}

const HEADER_WORDS = [
  /\bdate\b/, /\bvalue date\b/, /\bnarration\b/, /\bdescription\b/, /\bparticulars\b/, /\bdetails\b/, /\bremarks\b/,
  /\bdebit\b/, /\bwithdrawals?\b/, /\bcredit\b/, /\bdeposits?\b/, /\bamount\b/, /\bbalance\b/, /\breference\b/, /\bref\b/,
  /\bcheque\b/, /\butr\b/, /\bcurrency\b/, /\btransaction\b/, /\btransfer\b/, /\bstatus\b/, /\brecipient\b/, /\bpayout\b/,
];
const DATE = /\b\d{1,2}[/\-. ](?:\d{1,2}|[A-Za-z]{3,9})[/\-. ,]{1,2}\d{2,4}\b|\b\d{4}-\d{2}-\d{2}\b|\b[A-Za-z]{3,9}\s\d{1,2},?\s\d{4}\b/;
const AMOUNT = /^[-(+]?\s?(?:[A-Z]{3}\s?|[₹$€£]\s?)?\d{1,3}(?:[,\s]\d{2,3})*(?:\.\d{1,2})?\)?(?:\s?(?:CR|DR|Cr|Dr))?$|^[-(+]?\d+(?:\.\d{1,2})\)?$/;
const PAGE_LINE = /^(?:page\s*\d+(?:\s*(?:of|\/)\s*\d+)?|\d+\s*(?:of|\/)\s*\d+)$/i;

const isAmount = (text: string) => AMOUNT.test(text.trim());
const isDate = (text: string) => DATE.test(text);

/** Words on one baseline, left to right. Baselines within a fraction of the text height are the same line. */
export function groupLines(items: PdfItem[]): PdfItem[][] {
  const sorted = items.filter((item) => item.str.trim()).sort((a, b) => b.y - a.y || a.x - b.x);
  const lines: Array<{ y: number; items: PdfItem[] }> = [];
  for (const item of sorted) {
    const tolerance = Math.max(2, (item.h || 8) * 0.45);
    const line = lines.find((candidate) => Math.abs(candidate.y - item.y) <= tolerance);
    if (line) line.items.push(item);
    else lines.push({ y: item.y, items: [item] });
  }
  return lines.sort((a, b) => b.y - a.y).map((line) => line.items.sort((a, b) => a.x - b.x));
}

/** Neighbouring words become one cell unless a gap wider than about a character separates them. */
export function lineCells(line: PdfItem[]): PdfCell[] {
  const cells: PdfCell[] = [];
  for (const item of line) {
    const text = item.str.replace(/\s+/g, " ").trim();
    if (!text) continue;
    const last = cells[cells.length - 1];
    const gap = last ? item.x - last.x1 : Infinity;
    const join = Math.max(3, (item.h || 8) * 0.55);
    if (last && gap < join) {
      last.text = `${last.text}${gap > 0.6 ? " " : ""}${text}`;
      last.x1 = Math.max(last.x1, item.x + item.w);
    } else {
      cells.push({ text, x0: item.x, x1: item.x + item.w });
    }
  }
  return cells;
}

function headerScore(cells: PdfCell[]): number {
  const seen = new Set<number>();
  for (const cell of cells) {
    const text = cell.text.toLowerCase();
    if (isAmount(cell.text) || isDate(cell.text)) return 0;
    HEADER_WORDS.forEach((word, index) => { if (word.test(text)) seen.add(index); });
  }
  return seen.size;
}

/** The header column a cell belongs to: the one it overlaps most, else the nearest. */
function columnFor(cell: PdfCell, header: PdfCell[]): number {
  let best = 0;
  let bestOverlap = -Infinity;
  header.forEach((column, index) => {
    const overlap = Math.min(cell.x1, column.x1) - Math.max(cell.x0, column.x0);
    const distance = Math.abs((cell.x0 + cell.x1) / 2 - (column.x0 + column.x1) / 2);
    const score = overlap > 0 ? overlap : -distance;
    if (score > bestOverlap) { bestOverlap = score; best = index; }
  });
  return best;
}

/** One page of words per entry, in reading order. */
export function itemsToTable(pages: PdfItem[][]): { table: Table; headerFound: boolean } {
  const lines = pages.flatMap((page) => groupLines(page).map(lineCells)).filter((cells) => cells.length);
  const headerIndex = lines.slice(0, 120).reduce((best, cells, index) => (headerScore(cells) > (best < 0 ? 1 : headerScore(lines[best]!)) ? index : best), -1);

  if (headerIndex < 0) {
    // No header to align to: keep the lines that look like rows, and let the review step name the columns.
    const rows = lines.filter((cells) => cells.length >= 2 && cells.some((cell) => isAmount(cell.text)) && !PAGE_LINE.test(cells.map((c) => c.text).join(" ")));
    const width = rows.reduce((max, cells) => Math.max(max, cells.length), 0);
    const header = Array.from({ length: width }, (_, index) => `Column ${index + 1}`);
    return { table: [header, ...rows.map((cells) => Array.from({ length: width }, (_, index) => cells[index]?.text ?? ""))], headerFound: false };
  }

  const header = lines[headerIndex]!;
  const headerText = header.map((cell) => cell.text.toLowerCase()).join("|");
  const rows: string[][] = [];
  for (const cells of lines.slice(headerIndex + 1)) {
    const joined = cells.map((cell) => cell.text).join(" ");
    if (PAGE_LINE.test(joined.trim())) continue;
    if (cells.map((cell) => cell.text.toLowerCase()).join("|") === headerText) continue;
    const row = header.map(() => "");
    for (const cell of cells) {
      const column = columnFor(cell, header);
      row[column] = row[column] ? `${row[column]} ${cell.text}` : cell.text;
    }
    const hasMoney = cells.some((cell) => isAmount(cell.text));
    const hasDate = cells.some((cell) => isDate(cell.text));
    const previous = rows[rows.length - 1];
    if (!hasMoney && !hasDate && previous) {
      // A wrapped narration or reference continues the row above.
      row.forEach((text, index) => { if (text) previous[index] = previous[index] ? `${previous[index]} ${text}` : text; });
      continue;
    }
    if (!hasMoney && !hasDate) continue;
    rows.push(row);
  }
  return { table: [header.map((cell) => cell.text), ...rows], headerFound: true };
}

export interface PdfReadProgress { page: number; pages: number }

/**
 * Reads a PDF file in this browser. Nothing leaves the device. A password is
 * used only to open the file and is not kept.
 */
export async function readPdfTable(file: File, options: { password?: string; onProgress?: (progress: PdfReadProgress) => void } = {}): Promise<{ table: Table; pages: number; headerFound: boolean; text: string }> {
  const pdfjs = await import("pdfjs-dist");
  if (!pdfjs.GlobalWorkerOptions.workerSrc) {
    pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();
  }
  let doc: Awaited<ReturnType<typeof pdfjs.getDocument>["promise"]>;
  try {
    doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()), password: options.password }).promise;
  } catch (error) {
    if (error && typeof error === "object" && (error as { name?: string }).name === "PasswordException") {
      throw new PdfPasswordError((error as { code?: number }).code === pdfjs.PasswordResponses.INCORRECT_PASSWORD ? "incorrect" : "required");
    }
    throw new Error("This PDF couldn’t be opened. Try exporting the statement again, or as CSV.");
  }
  const pages: PdfItem[][] = [];
  try {
    for (let number = 1; number <= doc.numPages; number += 1) {
      options.onProgress?.({ page: number, pages: doc.numPages });
      const page = await doc.getPage(number);
      const content = await page.getTextContent();
      pages.push(content.items.flatMap((item) => ("str" in item && item.str.trim()
        ? [{ str: item.str, x: item.transform[4] as number, y: item.transform[5] as number, w: item.width, h: item.height || Math.abs(item.transform[3] as number) }]
        : [])));
      page.cleanup();
    }
  } finally {
    void doc.loadingTask.destroy();
  }
  if (!pages.some((page) => page.length)) throw new Error("This PDF is a scanned image with no text to read. Download the statement as CSV or Excel instead.");
  const { table, headerFound } = itemsToTable(pages);
  if (table.length < 2) throw new Error("No payment rows were found in this PDF. Try the CSV or Excel export.");
  // The first page's words (title, account details) say whose report or statement this is.
  const text = groupLines(pages[0] ?? []).map((line) => line.map((item) => item.str).join(" ")).join("\n");
  return { table, pages: doc.numPages, headerFound, text };
}
