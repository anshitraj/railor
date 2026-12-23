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
  /** Railor's own database: verified prices, capabilities, requirements, history, guides. */
  | "railor"
  /** A page on the provider's own website or an official regulator. */
  | "official"
  /** Any other web page or search result. */
  | "web"
  /** Reddit, Trustpilot, TechnoFino and forums: experiences, not facts. */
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
  // Request-local quote data. Never include it in snippets or public evidence.
  readonly comparisons = new Map<string, import("./price-comparison").PriceComparison[]>();
  private readonly items = new Map<string, Evidence>();
  private next = 1;

  add(item: Omit<Evidence, "id">): Evidence {
    // The same external web page found twice keeps one number, so citations stay stable.
    // Internal Railor/market tool results share UI deep-link URLs (e.g. /app/prices?... or
    // /guides/india-lrs-tcs-rules) across distinct datasets (tiers vs 90d history, separate tax
    // scenarios, dossier vs alerts) and are already memoized by exact args in runTool().
    if (item.url && item.kind !== "railor" && item.kind !== "market") {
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

export interface Printed { value: number; decimals: number; unit?: "bps" | "pct" }

const UNIT_MULTIPLIER: Record<string, { mult: number; decShift: number }> = {
  k: { mult: 1_000, decShift: 3 },
  thousand: { mult: 1_000, decShift: 3 },
  l: { mult: 100_000, decShift: 5 },
  lakh: { mult: 100_000, decShift: 5 },
  lakhs: { mult: 100_000, decShift: 5 },
  lac: { mult: 100_000, decShift: 5 },
  lacs: { mult: 100_000, decShift: 5 },
  m: { mult: 1_000_000, decShift: 6 },
  mn: { mult: 1_000_000, decShift: 6 },
  million: { mult: 1_000_000, decShift: 6 },
  crore: { mult: 10_000_000, decShift: 7 },
  crores: { mult: 10_000_000, decShift: 7 },
  cr: { mult: 10_000_000, decShift: 7 },
  b: { mult: 1_000_000_000, decShift: 9 },
  bn: { mult: 1_000_000_000, decShift: 9 },
  billion: { mult: 1_000_000_000, decShift: 9 },
};

const FIGURE_RE =
  /(?<![\w.])(\d{1,3}(?:,\d{2,3})+|\d+)(?:\.(\d+))?(?:\s*(%|bps\b|basis\s+points?\b|lakhs?\b|lacs?\b|crores?\b|cr\b|millions?\b|billions?\b|thousands?\b|mn\b|bn\b|[kKmMbB](?![a-zA-Z]))|L(?![a-zA-Z]))?/gi;

/**
 * Figures as written: "₹83,412.50", "0.57%", "35 bps", "$1,700", "2.5k",
 * "₹10 lakh", "$1 million", "₹1.5 crore". Years, small counts, and legal form
 * codes like "E12" are skipped.
 */
export function printedFigures(text: string): Printed[] {
  const figures: Printed[] = [];
  for (const match of text.matchAll(FIGURE_RE)) {
    const whole = match[1]!.replace(/,/g, "");
    const fraction = match[2] ?? "";
    const rawSuffix = (match[3] ?? (match[0].endsWith("L") ? "l" : "")).trim().toLowerCase();
    let value = Number(`${whole}${fraction ? `.${fraction}` : ""}`);
    if (!Number.isFinite(value)) continue;
    let decimals = fraction.length;

    let unit: Printed["unit"];
    if (rawSuffix === "%") {
      unit = "pct";
    } else if (rawSuffix === "bps" || rawSuffix.startsWith("basis point")) {
      unit = "bps";
    } else if (rawSuffix && UNIT_MULTIPLIER[rawSuffix]) {
      const { mult, decShift } = UNIT_MULTIPLIER[rawSuffix]!;
      value *= mult;
      decimals = Math.max(0, decimals - decShift);
    }

    // 2025, 2026: dates, not figures. Single-digit plain counts ("3 providers", "1–2 days") are too common to check.
    if (!fraction && !rawSuffix && /^(19|20)\d\d$/.test(whole)) continue;
    if (!fraction && !rawSuffix && value < 10) continue;
    // Skip ordinal/day/code numbers immediately preceded by legal codes, calendar months, or fiscal-year ranges ("FY 2026-27", "April 15", "December 8–9").
    const idx = match.index ?? 0;
    const prefix = text.slice(Math.max(0, idx - 18), idx);
    if (
      !fraction &&
      !rawSuffix &&
      (/(?:\b(?:Section|Sec\.?|Form|Rule|Article|Chapter|Subclass|MT|ISO|FY)\s*|§\s*)$/i.test(prefix) ||
        /\b(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+(?:\d{1,2}\s*[-–]\s*)?$/i.test(prefix) ||
        /(?:19|20)\d\d\s*[-–/]\s*$/.test(prefix) ||
        /(?:19|20)\d\d[-/]\d{1,2}[-/]$/.test(prefix))
    ) {
      continue;
    }

    figures.push(unit ? { value, decimals, unit } : { value, decimals });
  }
  return figures;
}

/**
 * Every number in a body of evidence text — including expanded k / m / million /
 * lakh / crore / billion forms AND bps <-> % equivalents so "₹10 lakh" in a
 * guide verifies "₹10,00,000" in the answer (and vice versa).
 */
export function evidenceNumbers(content: string): number[] {
  const out: number[] = [];
  for (const match of content.matchAll(
    /-?(\d{1,3}(?:,\d{2,3})+|\d+)(?:\.(\d+))?(?:\s*(%|bps\b|basis\s+points?\b|lakhs?\b|lacs?\b|crores?\b|cr\b|millions?\b|billions?\b|thousands?\b|mn\b|bn\b|[kKmMbB](?![a-zA-Z]))|L(?![a-zA-Z]))?/gi,
  )) {
    const whole = match[1]!.replace(/,/g, "");
    const fraction = match[2] ?? "";
    const base = Math.abs(Number(`${whole}${fraction ? `.${fraction}` : ""}`));
    if (!Number.isFinite(base)) continue;
    out.push(base);
    const suffix = (match[3] ?? (match[0].endsWith("L") ? "l" : "")).trim().toLowerCase();
    if (suffix && UNIT_MULTIPLIER[suffix]) {
      out.push(base * UNIT_MULTIPLIER[suffix]!.mult);
    } else if (suffix === "bps" || suffix.startsWith("basis point")) {
      out.push(base / 100); // 35 bps === 0.35%
      out.push(base / 10_000);
    } else if (suffix === "%") {
      out.push(base * 100); // 0.35% === 35 bps
      out.push(base / 100); // 0.35% === 0.0035 ratio
    }
  }
  return out;
}

/** A printed figure matches evidence when they agree to the precision it was printed at (including bps <-> % equivalence). */
export function figureMatches(figure: Printed, numbers: number[]): boolean {
  const close = (target: number, decimals: number) => {
    const rounding = 0.5 * 10 ** -decimals;
    const tolerance = Math.max(rounding, Math.abs(target) * 0.0025);
    return numbers.some((number) => Math.abs(number - target) <= tolerance);
  };
  if (close(figure.value, figure.decimals)) return true;
  if (figure.unit === "bps") {
    return close(figure.value / 100, figure.decimals + 2) || close(figure.value / 10_000, figure.decimals + 4);
  }
  if (figure.unit === "pct") {
    return close(figure.value * 100, Math.max(0, figure.decimals - 2)) || close(figure.value / 100, figure.decimals + 2);
  }
  return false;
}

export type CheckStatus = "verified" | "unverified" | "uncited";
export interface CheckedText { status: CheckStatus; evidence: string[]; unmatched: number[] }

/** Checks one statement against the evidence it cites. Optional `questionNumbers` allows echoing figures from the user's own question only when valid evidence is cited. */
export function checkStatement(text: string, cited: string[], ledger: EvidenceLedger, questionNumbers: number[] = []): CheckedText {
  const evidence = [...new Set(cited.map((id) => id.trim().toUpperCase()))].filter((id) => ledger.get(id));
  const figures = printedFigures(text);
  if (!evidence.length) return { status: "uncited", evidence, unmatched: figures.map((figure) => figure.value) };
  const numbers = [
    ...evidence.flatMap((id) => evidenceNumbers(ledger.get(id)!.content)),
    ...questionNumbers,
  ];
  const unmatched = figures.filter((figure) => !figureMatches(figure, numbers)).map((figure) => figure.value);
  return { status: unmatched.length ? "unverified" : "verified", evidence, unmatched };
}
