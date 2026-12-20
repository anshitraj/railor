import "server-only";
import { getDb, pricingWindows } from "@railor/database";
import { sql } from "drizzle-orm";
import { HOUR, legacyPlan, schedule, ticketId, type Ticket } from "./collection-plan";
import { cached } from "./cache";
import { CURRENCY_HOME_COUNTRY } from "./price-destination";
import { currencyUnit } from "./quote-evidence";
import type { Observation, Rail } from "./intraday";

/** Each scheduled check has a single outcome, even when several providers failed. */
export type GapCause = "missed" | "empty" | "missingReference" | "unknownMethod" | "incomplete" |
  "ambiguous" | "noPeer" | "differentTerms" | "otherPair" | "unconfirmed";
export type RouteQuality = {
  ticket: Ticket;
  key: string;
  expected: number;
  activeExpected: number;
  trackingSince: string | null;
  gaps: Partial<Record<GapCause, number>>;
  captured: number;
  observed: number;
  matched: number;
  lastObserved: string | null;
  comparable: number;
  documented: number;
  depth: { payIn: Rail; payOut: Rail; benchmark: string; slots: number; days: number } | null;
  readiness: "no_history" | "partial" | "below_target" | "ready" | "short_period";
  providers: { slug: string; name: string; observed: number; matched: number }[];
  pair: {
    left: string; right: string; payIn: Rail; payOut: Rail;
    leftSlug: string; rightSlug: string; leftProduct: string; rightProduct: string;
    origin: string; destination: string; benchmark: string;
    offer: Observation["offer"]; matched: number; documented: number;
  } | null;
};
export type QualityReport = { days: 7 | 28 | 30; start: string; end: string; eligibility: "documented" | "all"; routes: RouteQuality[] };
type Totals = Omit<RouteQuality,"expected" | "activeExpected" | "trackingSince" | "ticket" | "pair" | "readiness"> & {
  pairs: NonNullable<RouteQuality["pair"]>[];
  launch: string | null;
  upgrade: string | null;
};
const plan = schedule.map(({ ticket, every, offset }) => {
  const old = legacyPlan(ticket);
  return { key: ticketId(ticket), ticket, every, offset, previous: old?.every ?? null, phase: old?.offset ?? null,
    origin: CURRENCY_HOME_COUNTRY[ticket.from], destination: CURRENCY_HOME_COUNTRY[ticket.to],
    send_unit: currencyUnit(ticket.from), receive_unit: currencyUnit(ticket.to) };
});

export function qualityPeriod(days: QualityReport["days"], now = Date.now()) {
  const day = 24 * HOUR;
  const end = Math.floor(now / day) * day;
  return { days, start: new Date(end - days * day).toISOString(), end: new Date(end).toISOString() };
}

/**
 * Infer launch from the first valid scheduled window anywhere in the collector,
 * even if empty. Starting separately at each route's first successful quote
 * would hide outages. The first tagged window marks the change in frequency.
 * Only metadata and counts leave Postgres.
 * Eligibility mirrors matchedGroups. A provider with multiple eligible products
 * in one method/offer group is ambiguous and cannot help that group qualify.
 */
async function qualityTotals(period: ReturnType<typeof qualityPeriod>, eligibility:QualityReport["eligibility"]) {
  const db = await getDb();
  // Apply profile evidence after resolving duplicate products, before ranking
  // pairs. Both counts share a window, with no second scan of pricing_windows.
  const qualifies=eligibility==="documented"?sql`single and documented`:sql`single`;
  const result = await db.execute(sql`
    with plan as (
      select * from jsonb_to_recordset(${JSON.stringify(plan)}::jsonb)
        as t(key text, ticket jsonb, every int, "offset" int, previous int, phase int,
          origin text, destination text, send_unit numeric, receive_unit numeric)
    ), valid as not materialized (
      select w.route_key, w.slot, w.captured_at, w.payload, (w.payload ? 'schedule') as tagged,
        t.origin as home, t.destination as target, t.send_unit, t.receive_unit
      from ${pricingWindows} w
      join plan t on w.route_key = t.key and w.payload->'ticket' = t.ticket
      where w.slot < ${period.end}::timestamptz
        and w.slot = date_trunc('hour', w.slot, 'UTC')
        and case when w.payload ? 'schedule' then
              w.payload->'schedule' = jsonb_build_object('every',t.every,'offset',t."offset")
              and extract(hour from w.slot at time zone 'UTC')::int % t.every = t."offset"
            else extract(hour from w.slot at time zone 'UTC')::int % t.previous = t.phase end
        and w.payload->>'direction' = 'send' and w.payload->>'version' = '1'
    ), epochs as materialized (
      select (select slot from valid order by slot limit 1) as launch,
        (select slot from valid where tagged order by slot limit 1) as upgrade
    ), scheduled as (
      select * from valid where slot >= ${period.start}::timestamptz
    ), seen as (
      select route_key, slot, payload->>'origin' as origin, payload->>'destination' as destination,
        payload#>>'{reference,source}' as benchmark, q.slug, q.name, q.product,
        q."payIn" as funding, q."payOut" as payout, q.offer, q."observedAt" as stamp,
        q.eligibility = 'documented' as documented,
        -- A coverage test at capture time, separate from current proposal eligibility.
        -- Match netCheck rounding on the payout and a source-currency fee.
        q.offer = 'unmarked' and coalesce(q."checkoutCredit",0) = 0
          and payload->>'origin' = home and payload->>'destination' = target
          and nullif(trim(payload#>>'{reference,source}'),'') is not null
          and captured_at >= slot and captured_at < slot + interval '1 hour'
          and (payload#>>'{reference,observedAt}')::timestamptz between captured_at - interval '15 minutes' and captured_at + interval '1 minute'
          and nullif(q."observedAt",'')::timestamptz between captured_at - interval '15 minutes' and captured_at + interval '1 minute'
          and (q."expiresAt" is null or q."expiresAt" > captured_at)
          and (payload#>>'{reference,rate}')::numeric > 0
          and q.payout <= (payload#>>'{ticket,amount}')::numeric * (payload#>>'{reference,rate}')::numeric
          and q."costBps" between 0 and 1499
          and abs(q."costBps" - 10000*(1-q.payout /
            nullif((payload#>>'{ticket,amount}')::numeric * (payload#>>'{reference,rate}')::numeric,0))) <= 0.5000001
          and q.fee >= 0 and q.rate > 0 and q.payout > 0
          and q.slug <> '' and q.name <> '' and q.url like 'https://%'
          and case when q."payoutRounding" is not null then
            -- Whole-unit evidence is validated by netCheck at capture. A conflict sets reason.
            q."payoutRounding"->>'kind' = 'whole_up' and q.slug='western-union'
              and q."payIn"='Bank' and q."payOut"='Bank'
              and q."feeCurrency" = payload#>>'{ticket,from}'
              and (q."payoutRounding"->>'gross')::numeric = (payload#>>'{ticket,amount}')::numeric + q.fee
              and (q."payoutRounding"->>'received')::numeric = ceil((payload#>>'{ticket,amount}')::numeric*q.rate)
              and q.payout = round((q."payoutRounding"->>'received')::numeric - q.fee*q.rate,2)
          else abs((payload#>>'{ticket,amount}')::numeric * q.rate - q.payout -
              case q."feeCurrency" when payload#>>'{ticket,from}' then q.fee*q.rate
                when payload#>>'{ticket,to}' then q.fee end)
              <= receive_unit + case when q."feeCurrency" = payload#>>'{ticket,from}' then q.rate*send_unit/2 else 0 end
          end
          as standard_price,
        coalesce(q.reason is null and q.slug is not null and q."payIn" <> 'Unknown' and q."payOut" <> 'Unknown'
          and q.offer in ('unmarked','intro','discount') and payload#>>'{reference,source}' is not null, false) as eligible
      from scheduled left join lateral jsonb_to_recordset(payload->'rows')
        as q(slug text, name text, product text, "payIn" text, "payOut" text, offer text, reason text, "observedAt" text, eligibility text,
          "expiresAt" timestamptz, url text, "payoutRounding" jsonb, "checkoutCredit" numeric, "costBps" numeric, fee numeric, rate numeric, payout numeric, "feeCurrency" text)
        on true
    ), unambiguous as (
      select *, eligible and count(*) filter (where eligible)
        over (partition by route_key, slot, funding, payout, offer, slug) = 1 as single
      from seen
    ), checks as (
      select *, single and count(*) filter(where single) over cohort >= 2 as comparable,
        single and documented and count(*) filter(where single and documented) over cohort >= 2 as confirmed,
        ${qualifies} and count(*) filter(where ${qualifies}) over cohort >= 2 as matched
      from unambiguous
      window cohort as (partition by route_key, slot, funding, payout, offer)
    ), depth_slots as (
      -- Only one row per qualifying slot and method. Provider membership may rotate.
      select route_key, slot, funding, payout, benchmark
      from checks where single and documented and standard_price
      group by route_key, slot, funding, payout, benchmark
      having count(distinct slug) >= 3
    ), depth as (
      select distinct on (route_key) route_key, jsonb_build_object(
        'payIn',funding, 'payOut',payout, 'benchmark',benchmark, 'slots',count(*),
        'days',count(distinct (slot at time zone 'UTC')::date)) as depth
      from depth_slots group by route_key, funding, payout, benchmark
      order by route_key, count(*) desc, count(distinct (slot at time zone 'UTC')::date) desc, funding, payout, benchmark
    ), providers as (
      select route_key, slug, max(name) as name, count(distinct slot)::int as observed,
        count(distinct slot) filter (where matched)::int as matched
      from checks where slug is not null group by route_key, slug
    ), strongest_series as (
      select distinct on (a.route_key, a.slug, b.slug) a.route_key,
        a.slug as left_slug, b.slug as right_slug, a.offer, count(*) as pair_count,
        jsonb_build_object('left',max(a.name),'right',max(b.name),'payIn',a.funding,'payOut',a.payout,
          'leftSlug',a.slug,'rightSlug',b.slug,'leftProduct',a.product,'rightProduct',b.product,
          'benchmark',a.benchmark,'origin',a.origin,'destination',a.destination,
          'offer',a.offer,'matched',count(*),'documented',count(*) filter(where a.documented and b.documented)) as pair
      from checks a join checks b using (route_key, slot, funding, payout, offer)
      where a.matched and b.matched and a.slug < b.slug
      group by a.route_key, a.origin, a.destination, a.benchmark, a.funding, a.payout, a.offer,
        a.slug, a.product, b.slug, b.product
      order by a.route_key, a.slug, b.slug, count(*) desc, (a.offer = 'unmarked') desc, a.funding, a.payout,
        a.offer, a.product, b.product, a.origin, a.destination, a.benchmark
    ), pair_lists as (
      select route_key, jsonb_agg(pair order by pair_count desc, (offer = 'unmarked') desc, left_slug, right_slug) as pairs
      from strongest_series group by route_key
    ), outcomes as (
      select route_key, slot, max(stamp) as latest, bool_or(comparable) as comparable, bool_or(confirmed) as confirmed,
        case
          when bool_or(matched) then 'matched'
          when bool_or(comparable) then 'unconfirmed'
          when count(slug) = 0 then 'empty'
          when bool_or(benchmark is null) then 'missingReference'
          when count(distinct slug) filter(where single) >= 2 then 'differentTerms'
          when bool_or(eligible and not single) then 'ambiguous'
          when bool_or(coalesce(funding,'Unknown') = 'Unknown' or coalesce(payout,'Unknown') = 'Unknown') then 'unknownMethod'
          when bool_or(not eligible) then 'incomplete'
          else 'noPeer'
        end as outcome
      from checks group by route_key, slot
    ), breakdown as (
      select route_key, outcome, count(*) as n, max(latest) as latest,
        count(*) filter(where comparable) as comparable, count(*) filter(where confirmed) as confirmed
      from outcomes group by route_key, outcome
    ), totals as (
      select route_key, sum(n)::int as captured, max(latest) as "lastObserved",
        sum(comparable)::int as comparable, sum(confirmed)::int as documented,
        (sum(n) filter(where outcome <> 'empty'))::int as observed,
        (sum(n) filter(where outcome = 'matched'))::int as matched,
        jsonb_object_agg(outcome,n) filter(where outcome <> 'matched') as gaps
      from breakdown group by route_key
    ), lists as (
      select route_key, jsonb_agg(jsonb_build_object('slug',slug,'name',name,'observed',observed,'matched',matched)
        order by matched desc, observed desc, slug) as providers
      from providers group by route_key
    )
    select route_key as key, launch, upgrade, coalesce(captured,0) as captured, "lastObserved",
      coalesce(comparable,0) as comparable, coalesce(documented,0) as documented, depth.depth,
      coalesce(matched,0) as matched, coalesce(observed,0) as observed, coalesce(gaps,'{}'::jsonb) as gaps,
      coalesce(providers,'[]'::jsonb) as providers,
      coalesce(pairs,'[]'::jsonb) as pairs
    from (select key as route_key from plan) routes cross join epochs
      left join depth using (route_key) left join totals using (route_key) left join lists using (route_key) left join pair_lists using (route_key)
  `);
  return new Map((result.rows as Totals[]).map(row => [row.key, row]));
}

function scheduleCounts(period: ReturnType<typeof qualityPeriod>, entry: typeof plan[number], launch: string | null, upgrade: string | null) {
  const first = entry.previous === null ? upgrade : launch;
  const trackingSince = first ? new Date(first).toISOString() : null;
  const active = trackingSince ? Date.parse(trackingSince) : Infinity;
  const revised = upgrade ? new Date(upgrade).getTime() : Infinity;
  const end = Date.parse(period.end);
  let expected = 0;
  let activeExpected = 0;
  for (let slot = Date.parse(period.start); slot < end; slot += HOUR) {
    const hour = slot / HOUR % 24;
    const due = slot < revised && entry.previous !== null && active < revised
      ? hour % entry.previous === entry.phase
      : hour % entry.every === entry.offset;
    if (due) {
      expected++;
      if (slot >= active) activeExpected++;
    }
  }
  return { expected, activeExpected, trackingSince };
}

/** Match either slug order in memory. A named pair never expands the cache key space. */
export async function readQuality(period: ReturnType<typeof qualityPeriod>, named?: { left:string; right:string },
  eligibility:QualityReport["eligibility"]="documented"): Promise<QualityReport> {
  const cacheKey = ["intraday-quality:v5", period.days, period.end,eligibility].join(":");
  const totals = await cached(cacheKey, 3_600_000, () => qualityTotals(period,eligibility));
  const routes = plan.map(entry => {
    const { pairs, launch, upgrade, ...counts } = totals.get(entry.key)!;
    const timing = scheduleCounts(period, entry, launch, upgrade);
    const pair = named ? pairs.find(p =>
      (p.leftSlug === named.left && p.rightSlug === named.right) ||
      (p.leftSlug === named.right && p.rightSlug === named.left)
    ) : pairs[0];
    const gaps = { ...counts.gaps };
    const missed = timing.activeExpected - counts.captured;
    if (missed > 0) gaps.missed = missed;
    const other = counts.matched - (pair?.matched ?? 0);
    if (other > 0) gaps.otherPair = other;
    const readiness:RouteQuality["readiness"] = !timing.activeExpected ? "no_history" :
      period.days !== 30 ? "short_period" :
      timing.activeExpected < timing.expected ? "partial" :
      (counts.depth?.slots ?? 0)*100 >= 95*timing.expected ? "ready" : "below_target";
    return { ticket:entry.ticket, ...timing, ...counts, gaps, readiness, pair: pair ?? null };
  });
  return { ...period, eligibility, routes };
}
