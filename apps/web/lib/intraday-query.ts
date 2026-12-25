import "server-only";
import { pricingWindows } from "@railor/database";
import { sql, type SQL } from "drizzle-orm";
import { legacyPlan, schedule, ticketId } from "./collection-plan";
import { CURRENCY_HOME_COUNTRY } from "./price-destination";
import { currencyUnit } from "./quote-evidence";
import { knownRails } from "./intraday";

export const capturePlan = schedule.map(({ ticket, every, offset }) => {
  const old = legacyPlan(ticket);
  return { key: ticketId(ticket), ticket, every, offset, previous: old?.every ?? null, phase: old?.offset ?? null,
    origin: CURRENCY_HOME_COUNTRY[ticket.from], destination: CURRENCY_HOME_COUNTRY[ticket.to],
    send_unit: currencyUnit(ticket.from), receive_unit: currencyUnit(ticket.to) };
});

// Decode only JSON numbers. A malformed historic price must not abort the
// entire coverage report or become eligible through text-to-number coercion.
const numeric = (field: SQL) => sql`case when jsonb_typeof(${field}) = 'number' then (${field})::numeric end`;
const rails = sql.join(knownRails.map(r => sql`${r}`), sql`, `);
// Require an actual instant. The silent JSON-path parse rejects impossible
// calendar dates before the cast, without relying on a PostgreSQL 16 function.
const instant = (field: SQL) => sql`case
  when ${field} ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}([.][0-9]+)?(Z|[+-][0-9]{2}:[0-9]{2})$'
   and jsonb_path_exists(to_jsonb(${field}), '$ ? (@.datetime() != null)', '{}'::jsonb, true)
  then (${field})::timestamptz end`;
// Match JavaScript trim() for identity and blank-product checks, including
// tabs and nonbreaking spaces. The actual stored product ID stays unchanged.
const whitespace = " \t\r\n\f\v\u00a0\u1680\u2000\u2001\u2002\u2003\u2004\u2005\u2006\u2007\u2008\u2009\u200a\u2028\u2029\u202f\u205f\u3000\ufeff";

// Validate the stored transaction before counting checks or exposing a window.
// Filters stay on the indexed columns. The existing legacy cadence remains valid.
export function validCaptures(where: SQL, ticket?: string) {
  return sql`plan as (
      select * from jsonb_to_recordset(${JSON.stringify(ticket ? capturePlan.filter(p=>p.key===ticket) : capturePlan)}::jsonb)
        as t(key text, ticket jsonb, every int, "offset" int, previous int, phase int,
          origin text, destination text, send_unit numeric, receive_unit numeric)
    ), valid as ${ticket ? sql`materialized` : sql`not materialized`} (
      select w.id, w.signals, w.route_key, w.slot, w.captured_at, w.payload, (w.payload ? 'schedule') as tagged,
        t.send_unit, t.receive_unit
      from ${pricingWindows} w
      join plan t on w.route_key = t.key and w.payload->'ticket' = t.ticket
        and w.payload->>'origin' = t.origin and w.payload->>'destination' = t.destination
      where ${where}
        and w.slot = date_trunc('hour', w.slot, 'UTC')
        and case when w.payload ? 'schedule' then
              w.payload->'schedule' = jsonb_build_object('every',t.every,'offset',t."offset")
              and extract(hour from w.slot at time zone 'UTC')::int % t.every = t."offset"
            else extract(hour from w.slot at time zone 'UTC')::int % t.previous = t.phase end
        and w.payload->>'direction' = 'send' and w.payload->'version' = '1'::jsonb
        and w.captured_at >= w.slot and w.captured_at < w.slot + interval '1 hour'
        and w.payload->>'capturedAt' = to_char(w.captured_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
        and jsonb_typeof(w.payload->'rows') = 'array'
        and not jsonb_path_exists(w.payload->'rows', '$[*] ? (@.type() != "object")')
    )`;
}

export const captureEpochs = sql`epochs as materialized (
      select (select slot from valid order by slot limit 1) as launch,
        (select slot from valid where tagged order by slot limit 1) as upgrade
    )`;

const standardPrice = sql`
        -- A coverage test at capture time, separate from current proposal eligibility.
        -- Match netCheck rounding on the payout and a source-currency fee.
        q.offer = 'unmarked' and (q."checkoutCredit" is null or q."checkoutCredit" = '0'::jsonb)
          and captured_at >= slot and captured_at < slot + interval '1 hour'
          and ${instant(sql`payload#>>'{reference,observedAt}'`)} between captured_at - interval '15 minutes' and captured_at + interval '1 minute'
          and q.observed_at between captured_at - interval '15 minutes' and captured_at + interval '1 minute'
          and (q."expiresAt" is null or ${instant(sql`q."expiresAt"`)} > captured_at)
          and q.payout <= amount * reference_rate
          and q."costBps" between 0 and 1499
          and q.url like 'https://%'
          and case when q."payoutRounding" is not null then
            -- Whole-unit evidence is validated by netCheck at capture. A conflict sets reason.
            q."payoutRounding"->>'kind' = 'whole_up' and q.slug='western-union'
              and q."payIn"='Bank' and q."payOut"='Bank'
              and q."feeCurrency" = payload#>>'{ticket,from}'
              and ${numeric(sql`q."payoutRounding"->'gross'`)} = amount + q.fee
              and ${numeric(sql`q."payoutRounding"->'received'`)} = ceil(amount*q.rate)
              and q.payout = round(ceil(amount*q.rate) - q.fee*q.rate,2)
          else abs(amount * q.rate - q.payout -
              case q."feeCurrency" when payload#>>'{ticket,from}' then q.fee*q.rate
                when payload#>>'{ticket,to}' then q.fee end)
              <= receive_unit + case when q."feeCurrency" = payload#>>'{ticket,from}' then q.rate*send_unit/2 else 0 end
          end`;

// The same per-provider and per-cohort rules drive both daily quality and
// 24-hour coverage. Only the quality report needs the stricter depth test.
export function checkedCaptures(start: string, options: { eligibility?: "all" | "documented"; depth?: boolean; alerts?: boolean } = {}) {
  const { eligibility, depth, alerts } = options;
  const qualifies=eligibility==="documented"?sql`single and documented`:sql`single`;
  return sql`scheduled as (
      select *, ${numeric(sql`payload#>'{reference,rate}'`)} as reference_rate,
        nullif(trim(payload#>>'{reference,source}'),'') as reference_source,
        (payload#>>'{ticket,amount}')::numeric as amount
      from valid where slot >= ${start}::timestamptz
        ${alerts ? sql`and jsonb_typeof(signals) = 'array' and signals <> '[]'::jsonb` : sql``}
    ), seen as (
      select route_key, slot, captured_at, tagged, payload->>'origin' as origin, payload->>'destination' as destination,
        case when reference_rate > 0 then reference_source end as benchmark, q.slug, q.name, q.product,
        q."payIn" as funding, q."payOut" as payout, q.offer,
        ${depth ? sql`to_char(q.observed_at at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')` : sql`q."observedAt"`} as stamp,
        q.eligibility = 'documented' as documented,
        ${alerts ? sql`id, signals, payload->'ticket' as ticket, q.recorded_slug, q.url, q.payout as amount_received, q.fee, q."feeCurrency",` : sql``}
        ${depth ? standardPrice : sql`false`} as standard_price,
        coalesce(q.reason is null and q.slug <> '' and q.slug !~ '^market:' and btrim(q.name,${whitespace}) <> ''
          and btrim(q.product,${whitespace}) <> '' and q."payIn" is not null and q."payOut" is not null
          and q.offer in ('unmarked','intro','discount') and reference_source is not null and lower(reference_source) not like 'daily %' and reference_rate > 0
          and q.fee >= 0 and q.rate > 0 and q.payout > 0
          and (q."checkoutCredit" is null or ${numeric(sql`q."checkoutCredit"`)} >= 0)
          and q."feeCurrency" in (payload#>>'{ticket,from}', payload#>>'{ticket,to}')
          and q."costBps" = trunc(q."costBps") and q."costBps" between -1500 and 6500
          and abs(q."costBps" - 10000*(1-q.payout/nullif(amount*reference_rate,0))) <= 0.5000001,
          false) as eligible
      from scheduled left join lateral jsonb_to_recordset(payload->'rows')
        as raw(slug text, name text, product jsonb, "payIn" text, "payOut" text, offer text, reason text, "observedAt" text, eligibility text,
          "expiresAt" text, url text, "payoutRounding" jsonb, "checkoutCredit" jsonb, "costBps" jsonb, fee jsonb, rate jsonb, payout jsonb, "feeCurrency" text)
        on true
      cross join lateral (
        select lower(btrim(raw.slug,${whitespace})) as slug, raw.slug as recorded_slug, raw.name,
          case when jsonb_typeof(raw.product)='string' then raw.product#>>'{}' end as product,
          raw.offer, raw.reason, raw."observedAt", raw.eligibility,
          ${depth ? sql`${instant(sql`raw."observedAt"`)} as observed_at,` : sql``}
          raw."expiresAt", raw.url, raw."payoutRounding", raw."checkoutCredit", raw."feeCurrency",
          case when raw."payIn" in (${rails}) then raw."payIn" end as "payIn",
          case when raw."payOut" in (${rails}) then raw."payOut" end as "payOut",
          ${numeric(sql`raw."costBps"`)} as "costBps", ${numeric(sql`raw.fee`)} as fee,
          ${numeric(sql`raw.rate`)} as rate, ${numeric(sql`raw.payout`)} as payout
      ) q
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
    )`;
}

// Keep empty checks. A comparable check needs a valid group, irrespective of
// the historical "comparable" bit or the number of other products on the ticket.
export const checkTotals = sql`by_slot as (
  select route_key as key, slot, tagged as scheduled, captured_at,
    count(slug)>0 as observed, bool_or(comparable) as matched
  from checks group by route_key, slot, tagged, captured_at
)`;

// Price alerts track a single product. They do not need a second provider.
// Match against the original observation and retain the original signal index.
export function supportedSignals(start: string) {
  return sql`${checkedCaptures(start, {alerts:true})},
    products as (
      select *, count(*) over (partition by route_key, slot, slug, product, funding, payout) as copies
      from seen
    ), supported as (
      select id, captured_at as captured, ticket, s.signal, (s.position-1)::int as idx
      from products p cross join lateral jsonb_array_elements(p.signals) with ordinality as s(signal,position)
      where p.copies=1 and p.eligible
        and s.signal->>'slug'=p.recorded_slug and s.signal->>'product'=p.product and s.signal->>'offer'=p.offer
        and s.signal->>'payIn'=p.funding and s.signal->>'payOut'=p.payout
        and s.signal->>'observedAt'=p.stamp and s.signal->>'url'=p.url
        and s.signal->'payout'=to_jsonb(p.amount_received) and s.signal->'fee'=to_jsonb(p.fee)
        and s.signal->>'feeCurrency'=p."feeCurrency"
    )`;
}
