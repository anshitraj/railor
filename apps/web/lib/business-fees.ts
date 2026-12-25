import { zendtFeeFigures } from "./zendt-fees";
import { indusIndFeePage, indusIndFigures, telexooFeePage, telexooFigures, veemFeePage, veemFigures } from "./wire-fees";
import { sbiBankFigures, sbiFeePage } from "./sbi-fees";
import { accountFeeFigures } from "./account-fees";
import { ruyaFeeFigures, ruyaFeePages } from "./ruya-fees";
import { orbitBankFigures, orbitFeePages } from "./orbit-fees";

export const relayFeePages = [
  { slug: "relay", name: "Relay · Local Network", rail: "local",
    url: "https://relayfi.com/hc/en-us/articles/34373772497940-Sending-an-international-wire-through-the-Local-Network/" },
  { slug: "relay", name: "Relay · SWIFT", rail: "swift",
    url: "https://relayfi.com/hc/en-us/articles/23261890453652-Sending-an-international-wire-through-the-Swift-Network/" },
] as const;

export const vertoFeePages = [
  { slug: "verto", name: "Verto · United Kingdom", url: "https://verto.co/pricing/united-kingdom/" },
  { slug: "verto", name: "Verto · Other markets", url: "https://verto.co/pricing/rest-of-the-world/" },
] as const;

export const businessFeePages = [...orbitFeePages, ...relayFeePages, ...vertoFeePages, ...ruyaFeePages];

/** Match only the outbound wire table. Each plan gets a label, so swapping
 * prices between two plans counts as a change even if the amounts stay put. */
function relayFigures(rail: "swift" | "local", text: string): string[] {
  const table = text.split(/\r?\n/).map(line => line.trim().replace(/[ \t]+/g, " "));
  const title = rail === "swift" ? "| Plan | Fee per SWIFT wire |" : "| Plan | Cost per Local Network wire |";
  const start = table.indexOf(title);
  if (start < 0 || start !== table.lastIndexOf(title) || !/^\| :?-{3,}:? \| :?-{3,}:? \|$/.test(table[start + 1] ?? "")) return [];
  const values = new Map<string, number>();
  for (const line of table.slice(start + 2)) {
    if (!line.startsWith("|")) break;
    const row = line.match(/^\| (Starter|Grow|Scale) Plan \| \$(\d{1,4}(?:\.\d{1,2})?)( USD)? \|$/);
    if (!row || values.has(row[1]!)) return [];
    values.set(row[1]!, Number(row[2]));
  }
  const plans = ["Starter", "Grow", "Scale"];
  return plans.every(plan => values.has(plan)) ? plans.map(plan => plan + " USD " + values.get(plan)) : [];
}

// Verto lists collections, cards and outgoing fees in the same document.
// Keep the order of the four plans, including the custom plan.
function vertoFigures(text: string): string[] {
  const lines = text.split(/\r?\n/).map(l => l.trim().replace(/^- /, "")).filter(Boolean);
  const at = lines.indexOf("Local payment fees");
  if (at < 0 || at !== lines.lastIndexOf("Local payment fees") ||
      !/^International payment fees(?:\*{3})? SWIFT$/.test(lines[at + 5] ?? "") || !/^#+ Hold$/.test(lines[at + 10] ?? "")) return [];
  const prices = (i: number) => lines.slice(i, i + 4);
  const local = prices(at + 1), swift = prices(at + 6);
  if (![...local, ...swift].every(v => /^(?:Free|Custom|\d{1,4}(?:\.\d{1,2})? USD)$/.test(v))) return [];
  return ["Local " + local.join(" / "), "SWIFT " + swift.join(" / ")];
}

export function businessFeeFigures(url: string | undefined, text: string): string[] | null {
  const zendt = zendtFeeFigures(url, text);
  if (zendt !== null) return zendt;
  if (url === indusIndFeePage.url) return indusIndFigures(text);
  if (url === veemFeePage.url) return veemFigures(text);
  if (url === telexooFeePage.url) return telexooFigures(text);
  if (url === sbiFeePage.url) return sbiBankFigures(text.split(/\r?\n/).map(l => l.trim().replace(/\s+/g, " ")).filter(Boolean));
  const relay = relayFeePages.find(p => p.url === url);
  if (relay) return relayFigures(relay.rail, text);
  if (vertoFeePages.some(p => p.url === url)) return vertoFigures(text);
  return ruyaFeeFigures(url, text) ?? orbitBankFigures(url, text) ?? accountFeeFigures(url, text);
}
