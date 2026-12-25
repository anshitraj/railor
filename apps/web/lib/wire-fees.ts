export const indusIndFeePage = {
  slug: "indusind-bank", name: "IndusInd Bank · Standard business service wire",
  url: "https://www.indusind.bank.in/content/dam/indusind-corporate/schedule-of-charges/trade-and-forex/Standard-Trade-Remittance-Pricing-SOC.pdf",
} as const;

export const veemFeePage = {
  slug: "veem", name: "Veem · Local-currency international wire",
  url: "https://help.veem.com/hc/en-us/articles/360033371254-veem-fees-and-timelines",
} as const;

export const telexooFeePage = {
  slug: "telexoo", name: "Telexoo · Shared-charge exchange margins",
  url: "https://www.telexoo.com/marges-et-tarifications",
} as const;

function linesOf(text: string) {
  return text.split(/\r?\n/).map(l => l.trim().replace(/\s+/g, " ")).filter(Boolean);
}

// The standard table and account-specific Exim tables have different fees.
// Keep both wire components, the revision and the corresponding tax scope.
export function indusIndFigures(text: string): string[] {
  const rows = linesOf(text);
  const heading = rows[0]?.match(/^\| Standard Trade & Remittance Pricing for IndusInd Bank, India \| \| \(w\.e\.f (\d{1,2}(?:st|nd|rd|th) [A-Za-z]{3} \d{4})\) \|$/);
  const header = "| 5 | Non-trade remittance charges | |";
  const start = rows.indexOf(header);
  const correspondent = rows.indexOf("| 7.5 | Correspondent Bank Charges | Specific to country/currency |");
  if (!heading || start < 3 || rows.lastIndexOf(header) !== start ||
      rows[start - 2] !== "| | Non-Trade-Remittance Charges | |" || rows[start - 1] !== "| --- | --- | --- |" ||
      !rows[start + 1]?.startsWith("| 5.1 | Inward Remittances |") || !rows[start + 2]?.startsWith("| 5.2 | FIRC Issuance charges |") ||
      !rows[start + 5]?.startsWith("| 5.5 | Forward Contract Processing Charges |") ||
      rows.filter(l => /^\| 5\.[34] \|/.test(l)).length !== 2 || correspondent <= start + 5 ||
      !rows.slice(correspondent).some(l => l.startsWith("| 1. The above prices are exclusive of any taxes or duties."))) return [];
  const outward = rows[start + 3]?.match(/^\| 5\.3 \| Outward Remittances other than Imports \(A2 Remittances\) \| Rs\. (\d{1,6})\/- per remittance \|$/);
  const swift = rows[start + 4]?.match(/^\| 5\.4 \| Swift \| ₹ (\d{1,6}) \|$/);
  if (!outward || !swift) return [];
  return ["Non-trade outward INR " + Number(outward[1]), "SWIFT INR " + Number(swift[1]), "Effective " + heading[1]];
}

// Keep sender and receiver fees separate. USD abroad has a distinct
// tariff, and the same-day ACH charge is for a different method.
export function veemFigures(text: string): string[] {
  const lines = linesOf(text);
  const start = lines.indexOf("#### Payables | Sending Payment Methods & Fees");
  const end = lines.indexOf("#### Receivables | Incoming Payment Methods & Fees");
  if (start < 0 || end <= start || lines.lastIndexOf(lines[start]!) !== start || lines.lastIndexOf(lines[end]!) !== end ||
      lines[start + 1] !== "| Payment method | Funding account | Transaction fee | Estimated delivery time |" ||
      lines[start + 2] !== "| --- | --- | --- | --- |") return [];
  const section = lines.slice(start + 3, end);
  const after = section.findIndex(l => !l.startsWith("|"));
  if (after < 1 || !section.slice(after).some(l => l.startsWith("** Exchange rates apply for international recipients"))) return [];
  const wires = section.filter(l => /International Wire \(Local currency\)/i.test(l));
  if (wires.length !== 1 || section.indexOf(wires[0]!) >= after) return [];
  const row = wires[0]!.match(/^\| International Wire \(Local currency\) \| Bank account \| \$(\d{1,4}(?:\.\d{1,2})?)\*\* \| ([1-9]\d?)[–-]([1-9]\d?) business days, depending on the country \|$/);
  if (!row || Number(row[2]) > Number(row[3])) return [];
  return ["Local-currency wire USD " + Number(row[1]), row[2] + "–" + row[3] + " business days"];
}

// Verify the tier boundaries as well as the percentage. A missing charge
// column or a different sharing arrangement cannot confirm this tariff.
const bands = ["Inférieur à CHF 1'000", "Entre CHF 1'000 et CHF 49'999.99",
  "Entre CHF 50'000 et CHF 99'999.99", "Entre CHF 100'000 et CHF 249'999.99", "Entre CHF 250'000 et CHF 499'999.99"];

export function telexooFigures(text: string): string[] {
  const lines = linesOf(text);
  const title = "| Montant à changer | Marge sur le taux interbancaire | Frais supplémentaires * |";
  const start = lines.indexOf(title);
  if (start < 0 || lines.lastIndexOf(title) !== start || lines[start + 1] !== "| --- | --- | --- |" ||
      lines[start + 7] !== "| À partir de CHF 500'000 | Nous contacter | |" ||
      lines[start + 8]?.startsWith("|") ||
      !lines.slice(start + 8, start + 11).some(l => l.startsWith("Tarifs valables pour les frais en mode partagé."))) return [];
  const figures = [];
  for (const [i, band] of bands.entries()) {
    const cells = lines[start + 2 + i]?.split("|").map(cell => cell.trim());
    if (!cells || cells.length !== 5 || cells[0] || cells[4] || cells[1] !== band ||
        !/^\d{1,2}\.\d{2}%$/.test(cells[2]!) || cells[3] !== "Aucun frais en +") return [];
    figures.push(band + " " + cells[2]);
  }
  return figures;
}
