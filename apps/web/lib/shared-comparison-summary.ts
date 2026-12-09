/** Picks the differences worth putting on a share card. Only facts the comparison already shows. */

import { condenseComparisonFact } from "./compare-presets";
import type { CompareTable } from "./compare";
import type { MatchupCardInput } from "./matchup-card";
import { NEEDS_CONFIRMATION, type RouteComparison } from "./route-comparison-model";
import type { MatchupRow } from "./gateway-matchup";

const NOT_CONFIRMED = "Not confirmed";

/** Rows where both are documented come before rows where only one is. */
function pick(rows: MatchupRow[]): MatchupRow[] {
  const known = (row: MatchupRow) => Number(row.a !== NOT_CONFIRMED) + Number(row.b !== NOT_CONFIRMED);
  return rows.filter((row) => row.a !== row.b && known(row) > 0).sort((x, y) => known(y) - known(x)).slice(0, 5);
}

function sentence(rows: MatchupRow[], context: string): string {
  // Lower-case for mid-sentence, but leave acronyms such as KYC alone.
  const differ = rows.slice(0, 3).map((row) => row.label.replace(/^[A-Z](?=[a-z])/, (letter) => letter.toLowerCase()));
  const found = differ.length ? `They differ on ${differ.join(", ")}.` : "No documented difference in the published details.";
  return `${context} ${found}`;
}

export function routeCard(comparison: RouteComparison): MatchupCardInput | null {
  const [a, b] = comparison.candidates;
  if (!a || !b) return null;
  const labels = [...new Set([...a.facts, ...b.facts].map((fact) => fact.label))];
  const value = (candidate: typeof a, label: string) => {
    const raw = candidate.facts.find((fact) => fact.label === label)?.value;
    if (!raw || raw === NEEDS_CONFIRMATION) return NOT_CONFIRMED;
    // The card has more room than a table cell: shorten only what will not fit.
    return raw.length <= 72 ? raw : condenseComparisonFact(label, raw);
  };
  const rows = pick(labels.map((label) => ({ label, a: value(a, label), b: value(b, label) })));
  const where = comparison.origin && comparison.destination ? `${comparison.origin} to ${comparison.destination}, ` : "";
  const who = comparison.request.customerType === "business" ? "business accounts" : "personal accounts";
  const context = `${where}${who}.`;
  return {
    names: [a.name, b.name],
    brands: [{ slug: a.slug, name: a.name, website: a.website }, { slug: b.slug, name: b.name, website: b.website }],
    verdict: sentence(rows, context.charAt(0).toUpperCase() + context.slice(1)),
    rows,
    footnote: `Published details, checked ${new Date(comparison.checkedAt).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" })}`,
  };
}

/** Older links compare capability tables, sometimes of more than two providers: the card names the first two. */
export function tableCard(table: CompareTable): MatchupCardInput | null {
  const [a, b] = table.providers;
  if (!a || !b) return null;
  const rows = pick(table.rows.map((row) => ({ label: row.label, a: row.cells[0]?.value ?? NOT_CONFIRMED, b: row.cells[1]?.value ?? NOT_CONFIRMED })));
  return { names: [a.name, b.name], brands: [{ slug: a.slug, name: a.name }, { slug: b.slug, name: b.name }], verdict: sentence(rows, "Side by side."), rows, footnote: "From Railor's provider records" };
}
