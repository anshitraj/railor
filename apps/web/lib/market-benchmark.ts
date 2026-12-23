import { summarize, type Insights } from "./fx-insights";
import type { ProviderHistory } from "./provider-history";
import { costComponents, sourcePage } from "./quote-evidence";

export type Source = "live_public" | "published";
export type Quote = Insights["days"][number]["rows"][number];
type Day = Insights["days"][number];
const positive = (value: number | null): value is number => value !== null && Number.isFinite(value) && value > 0;
const cents = (amount: number) => Math.round(amount * 100);
const rounded = (amount: number) => cents(amount) / 100;
export function median(values: number[]) {
  if (!values.length) return null;
  const sorted = [...values].sort((a,b) => a-b);
  const half = Math.floor(sorted.length/2);
  return sorted.length % 2 ? sorted[half]! : (sorted[half-1]! + sorted[half]!) / 2;
}

export function rank(payout: number, peers: Quote[]) {
  return 1 + peers.filter(p => cents(p.payout) > cents(payout)).length;
}

/** Keep the earlier payout/reference ratio fixed to isolate the reference move. */
function movement(now: Quote, before: Quote, ref: number | null, prior: number | null) {
  if (!positive(ref) || !positive(prior)) return null;
  const delta = rounded(now.payout - before.payout);
  const fx = rounded(before.payout * (ref / prior - 1));
  return {
    delta, fx, relative: rounded(delta - fx),
    changeBps: Math.round((before.payout / prior - now.payout / ref) * 10_000),
  };
}

function peersOn(day: Day, excluded: ReadonlySet<string>) {
  return day.rows.filter(r => !excluded.has(r.slug));
}

/** Select by observation count, never by price. Require a price on the market date. */
export function frequentPeers(report: Insights) {
  const latest = report.stats[0]?.latest.date;
  return report.stats.filter(p=>p.latest.date===latest)
    .sort((a,b)=>b.observations.length-a.observations.length || a.latest.slug.localeCompare(b.latest.slug))
    .slice(0,3).map(p=>p.latest.slug);
}

/** Never roll a stale peer into the latest market, or jump over a missing day. */
export function marketSnapshot(report: Insights, excluded: ReadonlySet<string> = new Set()) {
  let last = report.days.length - 1;
  while (last >= 0 && !report.days[last]!.rows.length) last--;
  const day = report.days[last];
  if (!day) return null;
  const rows = peersOn(day, excluded);
  // A single median or rank cannot describe a mixture of tariffs and public
  // quotes. Combined API requests build one market per source below.
  const source = rows[0]?.basis;
  if (rows.some(q => q.basis !== source)) return null;
  const previous = report.days[last - 1];
  const consecutive = previous && Date.parse(day.date) - Date.parse(previous.date) === 86_400_000;
  const prior = new Map((consecutive ? previous.rows : []).map(q => [q.slug, q]));
  const matched = rows.filter(q => prior.get(q.slug)?.basis === q.basis);
  const before = matched.map(q => prior.get(q.slug)!);
  const contested = rows.length >= 2;
  const entries = rows.map(q => {
    const old = prior.get(q.slug);
    const compared = matched.length >= 2 && old && old.basis === q.basis;
    const move = compared ? movement(q, old, day.reference, previous!.reference) : null;
    const host = sourcePage(q.url)?.host;
    const components = move && old && day.reference && host && sourcePage(old.url)?.host === host
      ? costComponents(report.route, old, q, day.reference / report.route.amount, move.changeBps)
      : null;
    return {
      ...q,
      rank: contested ? rank(q.payout, rows) : null,
      gap: contested ? rounded(rows[0]!.payout - q.payout) : null,
      rankChange: compared ? rank(old.payout, before) - rank(q.payout, matched) : null,
      previous: compared ? old : null,
      move, components,
    };
  });
  const typical = contested ? median(rows.map(q => q.payout)) : null;
  const slugs = new Set(rows.map(q=>q.slug));
  const fullPeerDays = contested ? report.days.filter(d =>
    d.rows.filter(q => q.basis === source && slugs.has(q.slug)).length === rows.length).length : 0;
  return {
    date: day.date, reference: day.reference, rows: entries, fullPeerDays,
    priorDate: matched.length >= 2 ? previous!.date : null, matched: matched.length,
    missingDays: report.days.length - 1 - last,
    comparableDays: report.days.filter(d => peersOn(d, excluded).filter(q => q.basis === source).length >= 2).length,
    medianPayout: typical, medianGapBps: typical !== null && positive(day.reference)
      ? Math.round((1 - typical / day.reference) * 10_000) : null,
  };
}
export type Snapshot = NonNullable<ReturnType<typeof marketSnapshot>>;

/** Summaries for the paid API and MCP. Even a combined request gets separate source groups. */
export function marketBenchmarks(history: ProviderHistory, basis: Source | "both") {
  const sources: Source[] = basis === "both" ? ["live_public", "published"] : [basis];
  return sources.flatMap(source => {
    const market = marketSnapshot(summarize(history, source));
    if (!market) return [];
    return [{
      basis: source, observedOn: market.date, priorDate: market.priorDate, daysSinceObservation: market.missingDays,
      comparableDays: market.comparableDays, providerCount: market.rows.length, matchedProviders: market.matched,
      fullPeerDays: market.fullPeerDays,
      medianPayout: market.medianPayout, medianGapBps: market.medianGapBps,
      leaders: market.rows.filter(q => q.rank === 1).map(q => q.slug),
      largestCostMove: market.rows.filter(q => q.move?.changeBps)
        .sort((a,b) => Math.abs(b.move!.changeBps) - Math.abs(a.move!.changeBps))
        .map(q => ({ slug: q.slug, changeBps: q.move!.changeBps, components: q.components }))[0] ?? null,
    }];
  });
}

export type Economics = { fundingRate?: number; contribution?: number; volume?: number };

/** Smallest increase needed to tie the best affordable rank. Never spend the unused budget. */
export function positionLimits(current: number, peers: Quote[], inputs: Economics, minimum?: number) {
  const { fundingRate, contribution } = inputs;
  if (!positive(current) || peers.length < 2) return null;
  const sorted = peers.map(p => rounded(p.payout)).sort((a,b) => b-a);
  const hold = sorted.find(p => p <= rounded(current)) ?? null;
  if (!fundingRate || !positive(fundingRate) || contribution == null || minimum == null ||
    !Number.isFinite(contribution) || !Number.isFinite(minimum) || contribution < 0 || minimum < 0)
    return { hold, cap: null, affordable: null };
  const cap = Math.floor(cents(current) + (contribution - minimum) * fundingRate * 100 + 1e-8) / 100;
  if (cap <= 0) return { hold, cap, affordable: null };
  const match = sorted.find(p => p <= cap);
  const payout = match && match > current ? match : Math.min(rounded(current), cap);
  return { hold, cap, affordable: { payout, rank: rank(payout, peers) } };
}

/** Funding rate in destination units per source unit. Non-FX costs are held fixed. */
export function scenario(current: number, proposed: number, peers: Quote[], inputs: Economics) {
  if (!(positive(current) && positive(proposed)) || peers.length < 2) return null;
  const { fundingRate, contribution, volume } = inputs;
  const increment = (cents(proposed) - cents(current)) / 100;
  const cost = fundingRate && positive(fundingRate) ? increment / fundingRate : null;
  const monthly = volume && Number.isSafeInteger(volume) && volume > 0 ? volume : null;
  const remaining = cost !== null && contribution !== undefined && Number.isFinite(contribution) && contribution >= 0
    ? contribution - cost : null;
  const after = remaining !== null && Math.abs(remaining) < 1e-10 ? 0 : remaining;
  const lift = cost !== null && cost > 0 && after !== null && after > 0 ? cost / after : null;
  return {
    beforeRank: rank(current, peers), afterRank: rank(proposed, peers),
    increment, cost, after, lift,
    monthlyCost: monthly !== null && cost !== null ? monthly * cost : null,
    extraTransfers: monthly !== null && lift !== null ? Math.ceil(monthly * lift - 1e-9) : null,
  };
}

/** Reprice a fixed spread on historical references. Use the identical peer set every day. */
export function backtest(report: Insights, market: Snapshot, peers: Quote[], current: number, proposed: number) {
  const ref = market.reference;
  if (!positive(ref) || peers.length < 2 || !positive(current) || !positive(proposed)) return null;
  const source = peers[0]!.basis;
  const slugs = new Set(peers.map(p => p.slug));
  if (slugs.size !== peers.length || peers.some(p => p.basis !== source)) return null;
  const targets: number[] = [];
  const audit: { date:string; reference:number; leader:number; before:number; after:number }[] = [];
  let days = 0, ledBefore = 0, ledAfter = 0, topThreeBefore = 0, topThreeAfter = 0;
  for (const day of report.days) {
    if (day.date >= market.date || !positive(day.reference)) continue;
    const set = day.rows.filter(q => q.basis === source && slugs.has(q.slug));
    if (set.length !== slugs.size) continue;
    days++;
    const start = rank(current / ref * day.reference, set);
    const end = rank(proposed / ref * day.reference, set);
    // Translate each day's best payout to the current reference. Round up so a tie is enough.
    const leader = set[0]!.payout;
    targets.push(Math.ceil(leader * ref / day.reference * 100 - 1e-8) / 100);
    audit.push({ date: day.date, reference: day.reference, leader, before: start, after: end });
    if (start === 1) ledBefore++;
    if (end === 1) ledAfter++;
    if (start <= 3) topThreeBefore++;
    if (end <= 3) topThreeAfter++;
  }
  targets.sort((a,b) => a-b);
  const required = Math.ceil(days * .8);
  const leadPayout = days >= 7 ? targets[required - 1]! : null;
  const excluded = report.days.filter(d => d.date < market.date).length - days;
  return { days, ledBefore, ledAfter, topThreeBefore, topThreeAfter, excluded, audit, leadPayout, required };
}
