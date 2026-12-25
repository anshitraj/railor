// Destination-specific threshold waivers must not pick up marketing
// amounts, fixed fees for another route or one-off cashback offers.
export const d360Page = { slug: "d360", name: "D360 Bank · Personal transfers",
  url: "https://d360.com/en/personal/international-transfers" } as const;
export const atlanticPages = [
  { slug: "atlantic-money", name: "Atlantic Money · UK business", currency: "GBP", url: "https://atlantic.money/gb/en/business" },
  { slug: "atlantic-money", name: "Atlantic Money · EU business", currency: "EUR", url: "https://atlantic.money/eu/en/business" },
  { slug: "atlantic-money", name: "Atlantic Money · Optional charges", currency: null,
    url: "https://support.atlantic.money/en/support/solutions/articles/101000507032-what-are-the-fees-" },
] as const;
const d360Markets = [
  ["MAD","Morocco in Moroccan dirhams"], ["INR","India in Indian rupees"],
  ["PKR","Pakistan in Pakistani rupees"], ["EGP","Egypt in Egyptian pounds"],
  ["PHP","the Philippines in Philippine pesos"], ["USD","the United States in US dollars"],
  ["JOD","Jordan in Jordanian dinars"], ["GBP","the United Kingdom in British pounds"],
] as const;

function d360Figures(lines: string[]): string[] {
  const figures: string[] = [];
  for (const [currency, market] of d360Markets) {
    const prefix = "Send money to " + market + " through the D360 Bank app, ";
    const rows = lines.filter(line => line.startsWith(prefix));
    if (rows.length !== 1) return [];
    const rule = rows[0]!.slice(prefix.length).match(/^with zero transfer fees on transfers of SAR (\d{1,6}(?:\.\d{1,2})?) or more\.$/);
    if (!rule || !(Number(rule[1]) > 0)) return [];
    figures.push(currency + " SAR 0 from SAR " + Number(rule[1]));
  }
  return figures;
}

function single(lines: string[], pattern: RegExp) {
  const matches = lines.map(line => line.match(pattern)?.[1]).filter(value => value != null);
  if (matches.length !== 1 || !(Number(matches[0]) > 0)) return null;
  return Number(matches[0]);
}

export function accountFeeFigures(url: string | undefined, text: string): string[] | null {
  const atlantic = atlanticPages.find(page => page.url === url);
  if (!atlantic && url !== d360Page.url) return null;
  const lines = text.split(/\r?\n/).map(line => line.trim().replace(/\s+/g, " ")).filter(Boolean);
  if (!atlantic) return d360Figures(lines);
  if (atlantic.currency) {
    const fee = single(lines, atlantic.currency === "GBP"
      ? /^With a flat £(\d{1,4}(?:\.\d{1,2})?) fee and the live exchange rate,/
      : /^With a flat €(\d{1,4}(?:\.\d{1,2})?) fee and the live exchange rate,/);
    return fee ? ["Standard " + atlantic.currency + " " + fee] : [];
  }
  const base = single(lines, /^We charge a £\/€(\d{1,4}(?:\.\d{1,2})?) flat fee per transfer,/);
  const express = single(lines, /^Delivery speed: where Express delivery is available, and you select it, we charge a small fee of (\d{1,2}(?:\.\d{1,4})?)% of the transfer amount\./);
  const title = lines.indexOf("- Last known rate");
  if (!base || !express || title < 0 || lines.lastIndexOf("- Last known rate") !== title) return [];
  const holiday = single(lines.slice(title + 1, title + 2), /^This option is subject to a (\d{1,2}(?:\.\d{1,4})?)% fee and /);
  if (!holiday) return [];
  return ["Standard GBP/EUR " + base, "Express " + express + "%", "Last known rate " + holiday + "%"];
}
