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

export const easnerPage = { slug: "easner", name: "Easner · Business fees", url: "https://www.easner.com/pricing" } as const;
export const vennPage = { slug: "venn", name: "Venn · Business plans", url: "https://www.venn.ca/pricing" } as const;
export const enjazPage = { slug: "enjaz", name: "Enjaz Instant · Albilad app to Pakistan",
  url: "https://www.bankalbilad.com.sa/en/personal/enjaz/Pages/api-pakistan.aspx" } as const;

function easnerFigures(lines: string[]): string[] {
  const header = "| Feature | Ease | Ease Plus | Ease Pro | Ease Gold |";
  const start = lines.indexOf(header);
  if (start < 0 || start !== lines.lastIndexOf(header) || lines[start + 1] !== "| --- | --- | --- | --- | --- |") return [];
  const fields = lines.slice(start + 2);
  const end = fields.findIndex(line => !line.startsWith("|"));
  const table = end < 0 ? fields : fields.slice(0, end);
  const prices: string[] = [];
  for (const name of ["Transfer fee", "Deposit fee*"]) {
    const rows = table.filter(line => line.startsWith("| " + name + " |"));
    const values = rows[0]?.split(" | ");
    if (!values || rows.length !== 1 || values.length !== 5 || values[4] !== "Talk to us |") return [];
    const rates = values.slice(1, 4);
    if (!rates.every(v => /^\d{1,2}(?:\.\d{1,4})?%$/.test(v))) return [];
    prices.push(name.replace("*", "") + " (Ease, Plus, Pro) " + rates.join(" / "));
  }
  return prices;
}

// Venn's cards list interest, cashback and account subscriptions beside
// the transfer fees. Match the named plan and rail, never a nearby amount.
function vennFigures(lines: string[]): string[] {
  const prices: string[] = [];
  for (const plan of ["Essentials", "Plus", "Pro"]) {
    const title = "### " + plan;
    const i = lines.indexOf(title);
    if (i < 0 || i !== lines.lastIndexOf(title)) return [];
    const tail = lines.slice(i + 1);
    const end = tail.findIndex(line => line.startsWith("#"));
    const section = end < 0 ? tail : tail.slice(0, end);
    const fx = single(section, /^- (\d{1,2}(?:\.\d{1,4})?)% FX rate$/);
    const wire = single(section, /^- \$(\d{1,3}(?:\.\d{1,2})?) per international wire$/);
    const local = section.filter(line => /local transfer/.test(line));
    const fee = local[0] === "- Free local transfers (EFT, ACH, SEPA)" ? 0
      : single(local, /^- \$(\d{1,3}(?:\.\d{1,2})?) per local transfer \(EFT, ACH, SEPA\)$/);
    if (!fx || !wire || local.length !== 1 || fee === null) return [];
    prices.push(plan + " FX " + fx + "%, local CAD " + fee + ", wire CAD " + wire);
  }
  return prices;
}

function enjazFigures(lines: string[]): string[] {
  const waiver = lines.filter(line => line.startsWith("The transfer fee is "));
  if (waiver.length !== 1 ||
      !/^The transfer fee is free on all Enjaz channels & alBilad e-channels \(Enjaz App, Albilad App, [^)]+\)$/.test(waiver[0]!) ||
      !lines.some(l => l.includes("transfer money to Pakistan") && l.includes("credit to beneficiary account"))) return [];
  const threshold = single(lines, /^Transfer via Enjaz Kiosk and Enjaz center must be equal or above (\d{1,6}) SAR to be free$/);
  return threshold ? ["Pakistan app SAR 0", "Kiosk and centre waiver from SAR " + threshold] : [];
}

export function accountFeeFigures(url: string | undefined, text: string): string[] | null {
  const atlantic = atlanticPages.find(page => page.url === url);
  if (!atlantic && ![d360Page, easnerPage, vennPage, enjazPage].some(p => p.url === url)) return null;
  const lines = text.split(/\r?\n/).map(line => line.trim().replace(/\s+/g, " ")).filter(Boolean);
  if (url === easnerPage.url) return easnerFigures(lines);
  if (url === vennPage.url) return vennFigures(lines);
  if (url === enjazPage.url) return enjazFigures(lines);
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
