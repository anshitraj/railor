import { median, rank, type Quote } from "./market-benchmark";

export type PriceTarget =
  | { kind: "first" | "third" | "median" | "affordable" | "hold" }
  | { kind: "payout" | "rate" | "fee"; value: number };

export type CompetitorShock = { slug: string; kind: "payout" | "fee"; pct: number };

export type PricingInput = {
  current: number;
  /** Original, comparable observations, excluding the chosen starting provider. */
  peers: Quote[];
  amount: number;
  from: string;
  to: string;
  target: PriceTarget;
  /** Source-currency deduction and destination units per source unit today. */
  ownFee?: number;
  ownRate?: number;
  /** Actual cost of buying the payout currency, in destination units per source unit. */
  fundingRate?: number;
  /** All margins, costs and monthly contributions are in source currency. */
  contribution?: number;
  minimum?: number;
  volume?: number;
  /** Percentage changes, e.g. -20 denotes a 20% cut. Volume is a user assumption. */
  demandPct?: number;
  fxPct?: number;
  trackFx?: boolean;
  competitor?: CompetitorShock;
};

export type PricingResult = {
  beforeRank: number;
  afterRank: number;
  proposed: number;
  increment: number;
  peers: Quote[];
  fundingRate: number | null;
  cost: number | null;
  after: number | null;
  /** Incremental funding cost per transfer times the projected transfer count. */
  monthlyCost: number | null;
  beforeMonthly: number | null;
  afterMonthly: number | null;
  monthlyDelta: number | null;
  projectedVolume: number | null;
  breakEvenVolume: number | null;
  extraTransfers: number | null;
  /** Fractional volume increase over today's volume to preserve today's contribution. */
  lift: number | null;
  cap: number | null;
  affordable: { rank: number; payout: number } | null;
  hold: number | null;
};

const positive = (n: number | null | undefined): n is number => n != null && Number.isFinite(n) && n > 0;
const nonNegative = (n: number | null | undefined): n is number => n != null && Number.isFinite(n) && n >= 0;
const money = (n: number) => Math.round(n * 100) / 100;
const validPayout = (n: number) => positive(money(n)) && Number.isSafeInteger(Math.round(n * 100));
const fail = (error: string) => ({ ok: false as const, error });

/**
 * Only perturb fees deducted from the sending amount. A fee added on top,
 * charged in a different currency or bundled into a total cannot be isolated.
 * Allow a cent for rounding the recorded payout and displayed exchange rate.
 */
export function comparableFee(q: Quote, amount: number, from: string): number | null {
  if (!positive(amount) || q.feeCurrency !== from || !nonNegative(q.fee) ||
      q.fee >= amount || !positive(q.rate) || !validPayout(q.payout)) return null;
  return Math.abs((amount - q.fee) * q.rate - money(q.payout)) <= 0.01000001 ? q.fee : null;
}

export function comparableRate(q: Quote, amount: number, from: string): number | null {
  return comparableFee(q, amount, from) === null ? null : q.rate;
}

function projectPeers({ peers, from, amount, competitor }: PricingInput, fx: number) {
  if (!peers.length) return fail("Choose at least one provider to compare with.");
  if (competitor && (!Number.isFinite(competitor.pct) || competitor.pct < -100 ||
       (competitor.kind === "payout" && competitor.pct === -100))) {
    return fail("A fee can fall to zero, but every payout must stay positive.");
  }
  const ids = new Set<string>();
  const projected: Quote[] = [];
  let matched = false;
  for (const q of peers) {
    const id = q.slug.toLowerCase().replace(/^market:/, "");
    if (ids.has(id) || q.date !== peers[0]!.date || q.basis !== peers[0]!.basis) {
      return fail("Compare each provider once, using the same date and price source.");
    }
    ids.add(id);
    if (!validPayout(q.payout)) return fail("One of the starting payouts is unavailable.");
    let payout = money(q.payout);
    let fee = q.fee;
    let rate = positive(q.rate) ? q.rate * fx : null;
    if (competitor && (competitor.slug === "all" || competitor.slug === q.slug)) {
      matched = true;
      if (competitor.kind === "fee") {
        const original = comparableFee(q, amount, from);
        if (!original) return fail(`Choose a payout change instead. ${q.name} has no comparable positive ${from} fee.`);
        fee = money(original * (1 + competitor.pct / 100));
        if (fee >= amount) return fail(`The new fee for ${q.name} would use up the transfer amount.`);
        payout += (original - fee) * q.rate!;
      } else if (competitor.pct !== 0) {
        payout *= 1 + competitor.pct / 100;
        // A payout alone does not say which component changed.
        fee = rate = null;
      }
    }
    payout = money(payout * fx);
    if (!validPayout(payout) || (rate !== null && !positive(rate))) return fail("Choose a smaller change to keep payouts in range.");
    // Do not copy historical rank, gap or cost metadata onto simulated prices.
    projected.push({ slug: q.slug, name: q.name, date: q.date, basis: q.basis, url: q.url, bps: null,
      payout, rate, fee, feeCurrency: fee === null ? null : q.feeCurrency });
  }
  if (competitor && !matched) return fail("Choose a competitor in the current comparison.");
  return { ok: true as const, peers: projected.sort((a, b) => b.payout - a.payout) };
}

/**
 * The send amount and other variable costs stay fixed. Peers follow FX, then
 * competitive targets use their projected payouts. Custom terms can be locked
 * in destination currency. They never receive the FX adjustment twice.
 */
export function simulatePricing(input: PricingInput): ({ ok: true } & PricingResult) | { ok: false; error: string } {
  const { amount, from, to, target, ownFee, ownRate, contribution, fundingRate, volume,
    minimum = 0, demandPct = 0, fxPct = 0, trackFx = true } = input;
  if (!validPayout(input.current) || !validPayout(amount) || !from || !to || from === to) {
    return fail("Choose two currencies and enter a positive transfer amount and current payout.");
  }
  if (fundingRate !== undefined && !positive(fundingRate)) return fail("Enter a positive funding rate.");
  if ((contribution !== undefined && !nonNegative(contribution)) || !nonNegative(minimum)) {
    return fail("Use zero or more for your starting margin and minimum margin.");
  }
  if (!Number.isFinite(fxPct) || fxPct <= -100) return fail("The exchange rate must stay above zero.");
  if (!Number.isFinite(demandPct) || demandPct < -100) return fail("Transfer volume cannot fall by more than 100%.");
  if ((volume !== undefined && (!Number.isSafeInteger(volume) || volume < 1)) ||
      (volume === undefined && demandPct !== 0)) return fail("Enter today's monthly transfer count as a positive whole number.");

  const current = money(input.current);
  const fx = 1 + fxPct / 100;
  const futureRate = fundingRate === undefined ? null : fundingRate * fx;
  if (futureRate !== null && !positive(futureRate)) return fail("Choose a smaller exchange rate change.");
  const simulated = projectPeers(input, fx);
  if (!simulated.ok) return simulated;
  const { peers } = simulated;
  const beforeRank = rank(current, input.peers);
  const hold = peers[beforeRank - 1]?.payout ?? null;
  const scale = trackFx ? fx : 1;
  // Solve for the maximum future payout and round down to protect the floor.
  const cap = contribution !== undefined && futureRate !== null
    ? Math.floor((current * fx + (contribution - minimum) * futureRate) * 100 + 1e-8) / 100 : null;
  let affordable: PricingResult["affordable"] = null;
  if (cap !== null && cap > 0) {
    const best = peers.find(p => p.payout <= cap);
    // A budget alternative always starts at the same funding spend. Its price
    // must stay the same when switching from a locked offer to this strategy.
    const payout = Math.min(cap, Math.max(money(current * fx), best?.payout ?? 0));
    if (validPayout(payout)) affordable = { payout, rank: rank(payout, peers) };
  }

  let proposed: number;
  switch (target.kind) {
    case "first": proposed = peers[0]!.payout; break;
    case "third":
      if (!peers[2]) return fail("Choose at least three competitors to match third place.");
      proposed = peers[2].payout;
      break;
    case "median": proposed = Math.ceil(median(peers.map(p => p.payout))! * 100 - 1e-8) / 100; break;
    case "hold":
      if (hold === null) return fail("You're already last. Choose a different rank to target.");
      proposed = hold;
      break;
    case "affordable":
      if (cap === null) return fail("Enter a current margin and funding rate to find your best affordable rank.");
      if (!affordable) return fail("No positive payout would leave your minimum margin.");
      proposed = affordable.payout;
      break;
    case "payout": proposed = money(target.value * scale); break;
    case "rate":
    case "fee": {
      if ((ownFee !== undefined && (!nonNegative(ownFee) || ownFee >= amount)) ||
          (target.kind === "fee" && ownFee === undefined)) {
        return fail(`Enter the current ${from} fee deducted from the transfer or test a payout instead.`);
      }
      // With no separate fee, a rate change is always an all-in rate on the full send amount.
      const net = amount - (ownFee ?? 0);
      const rate = ownRate ?? current / net;
      if (!positive(rate) || Math.abs(net * rate - current) > 0.01000001) {
        return fail("Your current fee and rate must match today's payout.");
      }
      if (target.kind === "fee") {
        if (!nonNegative(target.value) || target.value >= amount) return fail("The fee must be below the transfer amount.");
        proposed = money((current + (ownFee! - target.value) * rate) * scale);
      } else {
        if (!positive(target.value)) return fail("Enter a positive exchange rate.");
        proposed = money(net * target.value * scale);
      }
      break;
    }
  }
  if (!validPayout(proposed)) return fail("Choose a positive payout within range.");

  // Payout / shocked rate minus the original funding cost. FX alone does not
  // improve margins for an FX-linked payout, except for per-transfer rounding.
  // Subtract whole payout cents first so near-equal payouts don't turn a
  // mathematically exact break-even count into one unnecessary transfer.
  const currentCents = Math.round(current * 100);
  const incrementCents = Math.round(proposed * 100) - currentCents;
  const delta = (incrementCents - currentCents * fxPct / 100) / 100;
  const cost = futureRate === null ? null : Math.abs(delta) < 1e-10 ? 0 : delta / futureRate;
  const remaining = contribution !== undefined && cost !== null ? contribution - cost : null;
  const after = remaining !== null && Math.abs(remaining) < 1e-10 ? 0 : remaining;
  const projectedVolume = volume === undefined ? null : Math.round(volume + volume * demandPct / 100);
  const atVolume = (unit: number | null) => {
    if (projectedVolume === null || unit === null) return null;
    return projectedVolume === 0 ? 0 : unit * projectedVolume;
  };
  const monthlyCost = atVolume(cost);
  const beforeMonthly = contribution !== undefined && volume !== undefined ? volume * contribution : null;
  const afterMonthly = atVolume(after);
  const monthlyDelta = afterMonthly !== null && beforeMonthly !== null ? afterMonthly - beforeMonthly : null;
  const lift = positive(after) && contribution !== undefined ? Math.max(0, contribution / after - 1) : null;
  const breakEvenVolume = positive(after) && beforeMonthly !== null
    ? Math.ceil(Number((beforeMonthly / after).toPrecision(14))) : null;
  const extraTransfers = breakEvenVolume !== null && projectedVolume !== null ? Math.max(0, breakEvenVolume - projectedVolume) : null;
  if ([projectedVolume, breakEvenVolume].some(n => n !== null && !Number.isSafeInteger(n)) ||
      [cost, after, monthlyCost, beforeMonthly, afterMonthly, monthlyDelta, lift, cap].some(n => n !== null && !Number.isFinite(n))) {
    return fail("These assumptions exceed the calculator's range.");
  }
  return { ok: true, beforeRank, afterRank: rank(proposed, peers), proposed, increment: incrementCents / 100,
    peers, fundingRate: futureRate, cost, after, monthlyCost, beforeMonthly, afterMonthly, monthlyDelta,
    projectedVolume, breakEvenVolume, extraTransfers, lift, cap, affordable, hold };
}
