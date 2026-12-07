/**
 * Sunday watch rules: what changed for a company and its rivals between two days
 * of Railor's price snapshots, and where it stands today. Pure functions, so the
 * daily job, the page and the tests all read prices the same way.
 *
 * Every figure is a recipient amount for the same send amount and profile on
 * both days. A move is in basis points of the recipient amount: up means the
 * provider pays the recipient more, so it got cheaper for the sender.
 */

export interface SnapshotRow {
  providerSlug: string;
  providerName: string;
  amount: number;
  recipientAmount: number;
  /** The mid-market rate the day's check measured against, when it had one. */
  midMarketRate?: number | null;
}

export interface WatchSpec {
  companySlug: string;
  companyName: string;
  rivals: string[];
  thresholdBps: number;
}

export interface Corridor { from: string; to: string }

export type SundayAlertKind = "price_move" | "new_leader" | "rank_change";

export interface DetectedAlert {
  kind: SundayAlertKind;
  providerSlug: string;
  providerName: string;
  corridor: string;
  amount: number;
  before: number | null;
  after: number | null;
  deltaBps: number | null;
  headline: string;
  detail: string;
}

export interface CorridorStanding {
  corridor: string;
  from: string;
  to: string;
  amount: number;
  observedOn: string;
  providers: number;
  leader: { slug: string; name: string; recipient: number };
  runnerUp: { slug: string; name: string; recipient: number } | null;
  /** The company's place among every priced provider, 1 = pays the recipient most. Null when it was not priced. */
  company: { rank: number; recipient: number } | null;
  /** How far the company trails the leader, in bps. Null when it leads or was not priced. */
  gapBps: number | null;
  /** When the company leads: how many bps it could add to its price and still be cheapest. */
  headroomBps: number | null;
}

export const corridorLabel = (c: Corridor) => `${c.from}→${c.to}`;

export function bpsBetween(before: number, after: number): number {
  if (!(before > 0)) return 0;
  return Math.round(((after - before) / before) * 10_000);
}

export function formatAmount(value: number, currency: string): string {
  return `${value.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${currency}`;
}

function formatSend(amount: number, currency: string): string {
  return `${amount.toLocaleString("en-US", { maximumFractionDigits: 0 })} ${currency}`;
}

/** One row per provider, best payout first. Keeps the highest payout if a provider appears twice. */
export function ranked(rows: SnapshotRow[]): SnapshotRow[] {
  const best = new Map<string, SnapshotRow>();
  for (const row of rows) {
    if (!(row.recipientAmount > 0)) continue;
    const seen = best.get(row.providerSlug);
    if (!seen || row.recipientAmount > seen.recipientAmount) best.set(row.providerSlug, row);
  }
  return [...best.values()].sort((a, b) => b.recipientAmount - a.recipientAmount);
}

/** The send amount both days priced with the most providers, so the two days compare like for like. */
export function commonAmount(previous: SnapshotRow[], current: SnapshotRow[]): number | null {
  const counts = new Map<number, number>();
  const before = new Set(previous.map((r) => r.amount));
  for (const row of current) if (before.has(row.amount)) counts.set(row.amount, (counts.get(row.amount) ?? 0) + 1);
  let pick: number | null = null;
  let most = 0;
  for (const [amount, count] of counts) if (count > most) { most = count; pick = amount; }
  return pick;
}

export function corridorStanding(corridor: Corridor, rows: SnapshotRow[], watch: Pick<WatchSpec, "companySlug">, observedOn: string): CorridorStanding | null {
  const list = ranked(rows);
  const leader = list[0];
  if (!leader) return null;
  const runner = list[1] ?? null;
  const index = list.findIndex((r) => r.providerSlug === watch.companySlug);
  const company = index >= 0 ? { rank: index + 1, recipient: list[index]!.recipientAmount } : null;
  return {
    corridor: corridorLabel(corridor),
    from: corridor.from,
    to: corridor.to,
    amount: leader.amount,
    observedOn,
    providers: list.length,
    leader: { slug: leader.providerSlug, name: leader.providerName, recipient: leader.recipientAmount },
    runnerUp: runner ? { slug: runner.providerSlug, name: runner.providerName, recipient: runner.recipientAmount } : null,
    company,
    gapBps: company && company.rank > 1 ? -bpsBetween(leader.recipientAmount, company.recipient) : null,
    headroomBps: company?.rank === 1 && runner ? bpsBetween(runner.recipientAmount, company.recipient) : null,
  };
}

/**
 * What moved between two days on one corridor: tracked providers whose payout
 * moved by at least the threshold, a change of leader, and the company's rank.
 */
export function detectMoves(corridor: Corridor, previousRows: SnapshotRow[], currentRows: SnapshotRow[], watch: WatchSpec, days: { previous: string; current: string }): DetectedAlert[] {
  const amount = commonAmount(previousRows, currentRows);
  if (amount == null) return [];
  const before = ranked(previousRows.filter((r) => r.amount === amount));
  const after = ranked(currentRows.filter((r) => r.amount === amount));
  if (!before.length || !after.length) return [];

  const label = corridorLabel(corridor);
  const send = formatSend(amount, corridor.from);
  const tracked = new Set([watch.companySlug, ...watch.rivals]);
  const trackAll = watch.rivals.length === 0;
  const beforeBySlug = new Map(before.map((r) => [r.providerSlug, r]));
  const alerts: DetectedAlert[] = [];
  const isCompany = (slug: string) => slug === watch.companySlug;

  for (const now of after) {
    if (!trackAll && !tracked.has(now.providerSlug)) continue;
    const then = beforeBySlug.get(now.providerSlug);
    if (!then) continue;
    const delta = bpsBetween(then.recipientAmount, now.recipientAmount);
    if (Math.abs(delta) < Math.max(1, watch.thresholdBps)) continue;
    const cheaper = delta > 0;
    const size = `${Math.abs(delta)} bps`;
    alerts.push({
      kind: "price_move",
      providerSlug: now.providerSlug,
      providerName: now.providerName,
      corridor: label,
      amount,
      before: then.recipientAmount,
      after: now.recipientAmount,
      deltaBps: delta,
      headline: isCompany(now.providerSlug)
        ? `Your ${label} price moved: recipients get ${size} ${cheaper ? "more" : "less"}`
        : `${now.providerName} got ${cheaper ? "cheaper" : "dearer"} on ${label} (${cheaper ? "+" : "−"}${size})`,
      detail: `At ${send}: ${formatAmount(then.recipientAmount, corridor.to)} on ${days.previous} → ${formatAmount(now.recipientAmount, corridor.to)} on ${days.current}.`,
    });
  }

  const oldLeader = before[0]!;
  const newLeader = after[0]!;
  if (oldLeader.providerSlug !== newLeader.providerSlug) {
    alerts.push({
      kind: "new_leader",
      providerSlug: newLeader.providerSlug,
      providerName: newLeader.providerName,
      corridor: label,
      amount,
      before: oldLeader.recipientAmount,
      after: newLeader.recipientAmount,
      deltaBps: bpsBetween(oldLeader.recipientAmount, newLeader.recipientAmount),
      headline: isCompany(newLeader.providerSlug)
        ? `You took the lead on ${label} from ${oldLeader.providerName}`
        : isCompany(oldLeader.providerSlug)
          ? `${newLeader.providerName} took the ${label} lead from you`
          : `${newLeader.providerName} took the ${label} lead from ${oldLeader.providerName}`,
      detail: `At ${send}: ${newLeader.providerName} pays ${formatAmount(newLeader.recipientAmount, corridor.to)} on ${days.current}; ${oldLeader.providerName} led on ${days.previous} with ${formatAmount(oldLeader.recipientAmount, corridor.to)}.`,
    });
  }

  const rankBefore = before.findIndex((r) => isCompany(r.providerSlug));
  const rankAfter = after.findIndex((r) => isCompany(r.providerSlug));
  if (rankBefore >= 0 && rankAfter >= 0 && rankBefore !== rankAfter && !(rankAfter === 0 || rankBefore === 0)) {
    const company = after[rankAfter]!;
    alerts.push({
      kind: "rank_change",
      providerSlug: company.providerSlug,
      providerName: company.providerName,
      corridor: label,
      amount,
      before: before[rankBefore]!.recipientAmount,
      after: company.recipientAmount,
      deltaBps: bpsBetween(before[rankBefore]!.recipientAmount, company.recipientAmount),
      headline: `You moved from #${rankBefore + 1} to #${rankAfter + 1} on ${label}`,
      detail: `At ${send}, among ${after.length} priced providers on ${days.current}. The leader, ${newLeader.providerName}, pays ${formatAmount(newLeader.recipientAmount, corridor.to)}.`,
    });
  }

  return alerts;
}

/** Send amounts priced on both days, smallest first. */
export function amountsInBoth(previous: SnapshotRow[], current: SnapshotRow[]): number[] {
  const before = new Set(previous.map((r) => r.amount));
  return [...new Set(current.map((r) => r.amount))].filter((a) => before.has(a)).sort((a, b) => a - b);
}

/** What moved at every send amount both days priced: business prices move differently at $1k and $100k. */
export function detectMovesAllAmounts(corridor: Corridor, previousRows: SnapshotRow[], currentRows: SnapshotRow[], watch: WatchSpec, days: { previous: string; current: string }): DetectedAlert[] {
  return amountsInBoth(previousRows, currentRows).flatMap((amount) =>
    detectMoves(corridor, previousRows.filter((r) => r.amount === amount), currentRows.filter((r) => r.amount === amount), watch, days));
}

/** Where the company stands at each send amount priced that day, smallest first. */
export function standingsAllAmounts(corridor: Corridor, rows: SnapshotRow[], watch: Pick<WatchSpec, "companySlug">, observedOn: string): CorridorStanding[] {
  return [...new Set(rows.map((r) => r.amount))]
    .sort((a, b) => a - b)
    .map((amount) => corridorStanding(corridor, rows.filter((r) => r.amount === amount), watch, observedOn))
    .filter((s): s is CorridorStanding => s !== null);
}

const STABLECOINS = new Set(["USDT", "USDC"]);
/** A stablecoin corridor is priced from exchange order books, not transfer quotes. */
export const isStablecoinCorridor = (c: Corridor) => STABLECOINS.has(c.from);

export interface PartnerCost {
  from: string;
  to: string;
  name: string;
  feeBps: number;
  fxMarkupBps: number;
  fixedFee: number;
  monthlyVolume: number;
  typicalAmount: number;
}

export interface PartnerSaving {
  partner: string;
  corridor: string;
  from: string;
  /** The priced amount the comparison used: the one nearest the partner's typical transfer. */
  pricedAmount: number;
  observedOn: string;
  /** All-in cost through the partner, in bps of the amount sent. */
  partnerBps: number;
  best: { slug: string; name: string; bps: number };
  /** Positive: the best public price is cheaper than the partner by this many bps. */
  savingBps: number;
  /** In the sending currency, at the partner's monthly volume. */
  monthlySaving: number;
  annualSaving: number;
}

/** A provider's all-in cost in bps of the amount sent: what the recipient didn't get, against mid-market. */
export function costBps(amount: number, recipient: number, mid: number): number {
  if (!(amount > 0) || !(mid > 0)) return 0;
  return Math.round(((amount - recipient / mid) / amount) * 10_000);
}

/** The partner's cost in bps at a given amount: percentage fee and flat fee come off first, then the FX markup. */
export function partnerCostBps(partner: Pick<PartnerCost, "feeBps" | "fxMarkupBps" | "fixedFee">, amount: number): number {
  if (!(amount > 0)) return 0;
  const fee = (amount * partner.feeBps) / 10_000 + partner.fixedFee;
  const received = Math.max(0, amount - fee) * (1 - partner.fxMarkupBps / 10_000);
  return Math.round(((amount - received) / amount) * 10_000);
}

/**
 * What a company would save by moving its partner's volume to the cheapest
 * provider Railor priced on that corridor. Null when that day had no
 * mid-market rate to measure against.
 */
export function partnerSavings(partner: PartnerCost, rows: SnapshotRow[], observedOn: string): PartnerSaving | null {
  const amounts = [...new Set(rows.map((r) => r.amount))];
  if (!amounts.length) return null;
  const target = partner.typicalAmount > 0 ? partner.typicalAmount : amounts[0]!;
  const pricedAmount = amounts.sort((a, b) => Math.abs(Math.log(a / target)) - Math.abs(Math.log(b / target)))[0]!;
  const atAmount = ranked(rows.filter((r) => r.amount === pricedAmount));
  const mid = atAmount.find((r) => (r.midMarketRate ?? 0) > 0)?.midMarketRate;
  const leader = atAmount[0];
  if (!leader || !mid) return null;
  const bestBps = costBps(pricedAmount, leader.recipientAmount, mid);
  const partnerBps = partnerCostBps(partner, target);
  const savingBps = partnerBps - bestBps;
  const monthlySaving = Math.round((partner.monthlyVolume * savingBps) / 10_000);
  return {
    partner: partner.name,
    corridor: corridorLabel(partner),
    from: partner.from,
    pricedAmount,
    observedOn,
    partnerBps,
    best: { slug: leader.providerSlug, name: leader.providerName, bps: bestBps },
    savingBps,
    monthlySaving,
    annualSaving: monthlySaving * 12,
  };
}

/** RFC 4180 CSV: every field quoted when it needs to be, CRLF between rows. */
export function toCsv(header: string[], rows: Array<Array<string | number | null | undefined>>): string {
  const cell = (v: string | number | null | undefined) => {
    const text = v == null ? "" : String(v);
    // A leading =, +, - or @ would run as a formula in a spreadsheet.
    const safe = /^[=+\-@]/.test(text) && !/^-?\d/.test(text) ? `'${text}` : text;
    return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
  };
  return [header, ...rows].map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n";
}
