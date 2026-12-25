export const sbiFeePage = {
  slug: "sbi-remit", name: "SBI Remit · Bank deposits to the US, UK and UAE",
  url: "https://www.remit.co.jp/en/kaigaisoukin/exchangeratecommission/commission/",
} as const;

const markets = [
  ["United States", "USD"], ["United Kingdom (excluding Scotland)", "GBP"], ["United Arab Emirates", "AED"],
] as const;

function cells(line: string | undefined) {
  if (!line?.startsWith("|") || !line.endsWith("|")) return [];
  return line.slice(1, -1).split("|").map(cell => cell.trim());
}

// The first two currency columns often have identical labels. Verify the
// bank heading and merged flat-fee cell, independent of the cash-pickup tiers.
function singleTable(lines: string[], currency: string) {
  const labels = cells(lines[0]), rule = cells(lines[1]), units = cells(lines[2]);
  if (labels.length < 3 || labels[0] !== "Amount" || labels[1] !== "Cash pick-up" ||
      labels[2] !== "Transfer to bank account" || labels.slice(3).some(Boolean) ||
      rule.length !== labels.length || rule.some(item => !/^:?-{3,}:?$/.test(item)) ||
      units.length !== labels.length || units[0] !== "" || units[1] !== currency || units[2] !== currency ||
      units.slice(3).includes(currency)) return null;
  const bands = lines.slice(3).map(cells);
  if (bands.length < 2 || !/^1 yen [–-] /.test(bands[0]?.[0] ?? "") ||
      bands.some((row, i) => row.length !== labels.length ||
        !/^[\d,]+ yen [–-] (?:[\d,]+ yen|Maximum remittance amount※)$/.test(row[0]!) ||
        row[0]!.endsWith("amount※") !== (i === bands.length - 1) ||
        (i > 0 && row[2] !== ""))) return null;
  const price = bands[0]?.[2]?.match(/^([1-9]\d{0,2}(?:,\d{3})?|[1-9]\d{3,4}) ?yen$/);
  return price ? Number(price[1]!.replace(",", "")) : null;
}

export function sbiBankFigures(text: string[]): string[] {
  const figures: string[] = [];
  for (const [country, currency] of markets) {
    const title = "### " + country;
    const at = text.indexOf(title);
    if (at < 0 || at !== text.lastIndexOf(title)) return [];
    const end = text.findIndex((line, i) => i > at && line.startsWith("#"));
    // SBI prints each bank fee twice. Require both versions in full. A
    // change to a tiered tariff or a partial page needs human review.
    if (end < 0) return [];
    const section = text.slice(at + 1, end);
    const next = section.findIndex((line, i) => i > 0 && line.startsWith("| Amount |"));
    if (next <= 0) return [];
    const price = singleTable(section.slice(0, next), currency);
    if (price === null || price !== singleTable(section.slice(next), currency)) return [];
    figures.push(currency + " bank deposit JPY " + price);
  }
  return figures;
}
