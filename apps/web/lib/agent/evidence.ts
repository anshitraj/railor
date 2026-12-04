/**
 * Everything an agent learned, as numbered evidence. Tool results become
 * evidence when they come back, not when a model describes them, so a model
 * can cite "E4" but cannot write what E4 says.
 *
 * The final answer is checked against this ledger: a claim citing evidence
 * that does not exist is dropped, and a figure that appears in none of the
 * evidence it cites is marked unverified rather than shown as fact.
 */

export type EvidenceKind =
  /** Railor's own database: verified prices, capabilities, requirements, history. */
  | "railor"
  /** A page on the provider's own website. */
  | "official"
  /** Any other web page or search result. */
  | "web"
  /** Reddit and forums: experiences, not facts. */
  | "community"
  | "news"
  /** Public market data (mid-market FX). */
  | "market";

export interface Evidence {
  id: string;
  kind: EvidenceKind;
  title: string;
  url: string | null;
  observedAt: string | null;
  /** The text the evidence holds, used to check figures. Never sent to the browser in full. */
  content: string;
}

export type PublicEvidence = Omit<Evidence, "content"> & { snippet: string };

export class EvidenceLedger {
  private readonly items = new Map<string, Evidence>();
  private next = 1;

  add(item: Omit<Evidence, "id">): Evidence {
    // The same page found twice keeps one number, so citations stay stable.
    if (item.url) {
      for (const existing of this.items.values()) {
        if (existing.url === item.url && existing.kind === item.kind) {
          if (item.content.length > existing.content.length) existing.content = item.content;
          return existing;
        }
      }
    }
    const evidence = { ...item, id: `E${this.next++}` };
    this.items.set(evidence.id, evidence);
    return evidence;
  }

  get(id: string) { return this.items.get(id.trim().toUpperCase()); }
  all() { return [...this.items.values()]; }
  get size() { return this.items.size; }

  toPublic(ids?: Iterable<string>): PublicEvidence[] {
    const wanted = ids ? new Set([...ids].map((id) => id.trim().toUpperCase())) : null;
    return this.all()
      .filter((item) => !wanted || wanted.has(item.id))
      .map(({ content, ...rest }) => ({ ...rest, snippet: snippet(content) }));
  }
}

function snippet(content: string) {
  const text = content.replace(/\s+/g, " ").trim();
  return text.length > 220 ? `${text.slice(0, 217)}…` : text;
}

/* -------------------------------------------------------------------------- */
/* Checking figures                                                            */
/* -------------------------------------------------------------------------- */

interface Printed { value: number; decimals: number }

/** Figures as written: "₹83,412.50", "0.57%", "$1,700", "2.5k" (k/m expanded). Years and list markers are skipped. */
export function printedFigures(text: string): Printed[] {
  const figures: Printed[] = [];
  for (const match of text.matchAll(/(?<![\w.])(\d{1,3}(?:,\d{2,3})+|\d+)(?:\.(\d+))?\s*([kKmM](?![a-zA-Z]))?/g)) {
    const whole = match[1]!.replace(/,/g, "");
    const fraction = match[2] ?? "";
    let value = Number(`${whole}${fraction ? `.${fraction}` : ""}`);
    if (!Number.isFinite(value)) continue;
    let decimals = fraction.length;
    const suffix = match[3]?.toLowerCase();
    if (suffix === "k") { value *= 1_000; decimals = Math.max(0, decimals - 3); }
    if (suffix === "m") { value *= 1_000_000; decimals = Math.max(0, decimals - 6); }
    // 2025, 2026: dates, not figures. Single digits are counts ("3 providers", "1–2 days") too common to check.
    if (!fraction && !suffix && /^(19|20)\d\d$/.test(whole)) continue;
    if (!fraction && !suffix && value < 10) continue;
    figures.push({ value, decimals });
  }
  return figures;
}

/** Every number in a body of evidence text, commas removed. */
export function evidenceNumbers(content: string): number[] {
  return [...content.matchAll(/-?\d[\d,]*(?:\.\d+)?/g)]
    .map((match) => Number(match[0].replace(/,/g, "")))
    .filter((value) => Number.isFinite(value))
    .map(Math.abs);
}

/** A printed figure matches evidence when they agree to the precision it was printed at. */
export function figureMatches(figure: Printed, numbers: number[]): boolean {
  const rounding = 0.5 * 10 ** -figure.decimals;
  const tolerance = Math.max(rounding, Math.abs(figure.value) * 0.002);
  return numbers.some((number) => Math.abs(number - figure.value) <= tolerance);
}

export type CheckStatus = "verified" | "unverified" | "uncited";
export interface CheckedText { status: CheckStatus; evidence: string[]; unmatched: number[] }

/** Checks one statement against the evidence it cites. */
export function checkStatement(text: string, cited: string[], ledger: EvidenceLedger): CheckedText {
  const evidence = [...new Set(cited.map((id) => id.trim().toUpperCase()))].filter((id) => ledger.get(id));
  const figures = printedFigures(text);
  if (!evidence.length) return { status: "uncited", evidence, unmatched: figures.map((figure) => figure.value) };
  const numbers = evidence.flatMap((id) => evidenceNumbers(ledger.get(id)!.content));
  const unmatched = figures.filter((figure) => !figureMatches(figure, numbers)).map((figure) => figure.value);
  return { status: unmatched.length ? "unverified" : "verified", evidence, unmatched };
}
