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
