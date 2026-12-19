import "server-only";
import { getDb, pricingWindows } from "@railor/database";
import { sql } from "drizzle-orm";
import { HOUR, schedule, ticketId, type Ticket } from "./collection-plan";
import { cached } from "./cache";
import type { Observation, Rail } from "./intraday";

export type RouteQuality = {
  ticket: Ticket;
  key: string;
  expected: number;
  captured: number;
  matched: number;
  lastObserved: string | null;
  providers: { slug: string; name: string; observed: number; matched: number }[];
  pair: {
    left: string; right: string; payIn: Rail; payOut: Rail;
    leftSlug: string; rightSlug: string; leftProduct: string; rightProduct: string;
    origin: string; destination: string; benchmark: string;
    offer: Observation["offer"]; matched: number;
  } | null;
};
export type QualityReport = { days: 7 | 28; start: string; end: string; routes: RouteQuality[] };
type Totals = Omit<RouteQuality,"expected" | "ticket" | "pair"> & { pairs: NonNullable<RouteQuality["pair"]>[] };
const plan = schedule.map(({ ticket, every, offset }) => ({ key: ticketId(ticket), ticket, cadence: every, phase: offset }));

export function qualityPeriod(days: QualityReport["days"], now = Date.now()) {
  const day = 24 * HOUR;
  const end = Math.floor(now / day) * day;
  return { days, start: new Date(end - days * day).toISOString(), end: new Date(end).toISOString() };
}

/**
 * The denominator includes every scheduled check, including misses and the
 * period before the collector started. Only metadata and counts leave Postgres.
 * Eligibility mirrors matchedGroups. A provider with multiple eligible products
 * in one method/offer group is ambiguous and cannot help that group qualify.
 */
async function qualityTotals(period: ReturnType<typeof qualityPeriod>) {
  const db = await getDb();
  const result = await db.execute(sql`
    with scheduled as (
      select w.route_key, w.slot, w.payload
      from ${pricingWindows} w
      join jsonb_to_recordset(${JSON.stringify(plan)}::jsonb)
        as t(key text, ticket jsonb, cadence int, phase int)
        on w.route_key = t.key and w.payload->'ticket' = t.ticket
      where w.slot >= ${period.start}::timestamptz and w.slot < ${period.end}::timestamptz
        and w.slot = date_trunc('hour', w.slot, 'UTC')
        and extract(hour from w.slot at time zone 'UTC')::int % t.cadence = t.phase
        and w.payload->>'direction' = 'send' and w.payload->>'version' = '1'
    ), seen as (
      select route_key, slot, payload->>'origin' as origin, payload->>'destination' as destination,
        payload#>>'{reference,source}' as benchmark, q.slug, q.name, q.product,
        q."payIn" as funding, q."payOut" as payout, q.offer, q."observedAt" as stamp,
        q.reason is null and q.slug is not null and q."payIn" <> 'Unknown' and q."payOut" <> 'Unknown'
          and q.offer in ('unmarked','intro','discount') and payload#>>'{reference,source}' is not null as eligible
      from scheduled left join lateral jsonb_to_recordset(payload->'rows')
        as q(slug text, name text, product text, "payIn" text, "payOut" text, offer text, reason text, "observedAt" text)
        on true
    ), unambiguous as (
      select *, eligible and count(*) filter (where eligible)
        over (partition by route_key, slot, funding, payout, offer, slug) = 1 as single
      from seen
    ), checks as (
      select *, single and count(*) filter (where single)
        over (partition by route_key, slot, funding, payout, offer) >= 2 as matched
      from unambiguous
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
          'offer',a.offer,'matched',count(*)) as pair
      from checks a join checks b using (route_key, slot, funding, payout, offer)
      where a.matched and b.matched and a.slug < b.slug
      group by a.route_key, a.origin, a.destination, a.benchmark, a.funding, a.payout, a.offer,
        a.slug, a.product, b.slug, b.product
      order by a.route_key, a.slug, b.slug, count(*) desc, (a.offer = 'unmarked') desc, a.funding, a.payout,
        a.offer, a.product, b.product, a.origin, a.destination, a.benchmark
    ), pair_lists as (
      select route_key, jsonb_agg(pair order by pair_count desc, (offer = 'unmarked') desc, left_slug, right_slug) as pairs
      from strongest_series group by route_key
    ), totals as (
      select route_key, count(distinct slot)::int as captured, max(stamp) as "lastObserved",
        count(distinct slot) filter (where matched)::int as matched
      from checks group by route_key
    ), lists as (
      select route_key, jsonb_agg(jsonb_build_object('slug',slug,'name',name,'observed',observed,'matched',matched)
        order by matched desc, observed desc, slug) as providers
      from providers group by route_key
    )
    select route_key as key, captured, "lastObserved", matched, coalesce(providers,'[]'::jsonb) as providers,
      coalesce(pairs,'[]'::jsonb) as pairs
    from totals left join lists using (route_key) left join pair_lists using (route_key)
  `);
  return new Map((result.rows as Totals[]).map(row => [row.key, row]));
}

/** Match either slug order in memory. User input never enters the SQL or expands the cache key space. */
export async function readQuality(period: ReturnType<typeof qualityPeriod>, named?: { left:string; right:string }): Promise<QualityReport> {
  const cacheKey = ["intraday-quality:v2", period.days, period.end].join(":");
  const totals = await cached(cacheKey, 3_600_000, () => qualityTotals(period));
  const routes = plan.map(({ ticket, key, cadence }) => {
    const { pairs, ...counts } = totals.get(key) ?? {
      key, captured: 0, matched: 0, lastObserved: null, providers: [], pairs: [],
    };
    const pair = named ? pairs.find(p =>
      (p.leftSlug === named.left && p.rightSlug === named.right) ||
      (p.leftSlug === named.right && p.rightSlug === named.left)
    ) : pairs[0];
    return { ticket, expected: period.days * 24 / cadence, ...counts, pair: pair ?? null };
  });
  return { ...period, routes };
}
