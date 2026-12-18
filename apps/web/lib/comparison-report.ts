import "server-only";
import { and, count, countDistinct, desc, eq, gte, isNotNull, lt, sql } from "drizzle-orm";
import { comparisonChecks as checks, emailSubscriptions, getDb, rateAlerts, users } from "@railor/database";
import { z } from "zod";
import { istDayStart } from "./visits";

const currency = z.string().regex(/^[A-Z]{3}$/);
const base = z.object({ id: z.string().uuid(), from: currency, to: currency });
const bucket = z.enum(["none", "one", "multiple"]);
const eventSchema = z.discriminatedUnion("stage", [
  base.extend({ stage: z.literal("start"), outcome: z.literal("pending") }).strict(),
  base.extend({ stage: z.literal("quick"), outcome: z.union([bucket, z.literal("failed")]) }).strict(),
  base.extend({ stage: z.literal("full"), outcome: z.union([bucket, z.literal("failed")]) }).strict(),
  base.extend({ stage: z.literal("open"), outcome: bucket, provider: z.string().regex(/^[a-z0-9][a-z0-9._-]{0,79}$/) }).strict(),
]);
export type ComparisonEvent = z.infer<typeof eventSchema>;

// A later beacon may arrive before the earlier one. Prefer the full result to the preview,
// and keep the first provider clicked, even if the same comparison is opened again.
const stages = { start: 0, quick: 1, full: 2, open: 3 };
export async function recordComparisonEvent(raw: unknown, visitor: string, signedIn: boolean, at: Date) {
  const parsed = eventSchema.safeParse(raw);
  if (!parsed.success || parsed.data.from === parsed.data.to) return;
  const event = parsed.data;
  const pair = event.from + " → " + event.to;
  const fields = {
    stage: stages[event.stage],
    outcome: event.outcome,
    provider: event.stage === "open" ? event.provider : null,
  };
  const db = await getDb();
  await db.insert(checks).values({ id: event.id, pair, visitor, signedIn, createdAt: at, ...fields })
    .onConflictDoUpdate({
      target: checks.id, set: fields,
      setWhere: and(eq(checks.visitor, visitor), eq(checks.pair, pair), lt(checks.stage, fields.stage)),
    });
}

export async function loadComparisonReport(at = new Date()) {
  const db = await getDb();
  const since = istDayStart(at, 6);
  const week = gte(checks.createdAt, since);
  const metrics = {
    starts: count(),
    visitors: countDistinct(checks.visitor),
    complete: sql<number>`count(*) filter (where ${checks.outcome} in ('one', 'multiple'))::int`,
    multiple: sql<number>`count(*) filter (where ${checks.outcome} = 'multiple')::int`,
    empty: sql<number>`count(*) filter (where ${checks.outcome} = 'none')::int`,
    failed: sql<number>`count(*) filter (where ${checks.outcome} = 'failed')::int`,
    opens: count(checks.provider),
    usefulOpens: sql<number>`count(${checks.provider}) filter (where ${checks.outcome} = 'multiple')::int`,
  };
  const [[all], audiences, routes, providers, [alerts], [confirmed]] = await Promise.all([
    db.select(metrics).from(checks).where(week),
    db.select({ signedIn: checks.signedIn, ...metrics }).from(checks).where(week).groupBy(checks.signedIn),
    db.select({ pair: checks.pair, ...metrics }).from(checks).where(week).groupBy(checks.pair).orderBy(desc(count()), checks.pair).limit(10),
    db.select({ provider: checks.provider, opens: count() }).from(checks).where(and(week, isNotNull(checks.provider)))
      .groupBy(checks.provider).orderBy(desc(count()), checks.provider).limit(5),
    db.select({ n: count() }).from(rateAlerts).innerJoin(users, eq(users.id, rateAlerts.userId))
      .where(and(gte(rateAlerts.createdAt, since), eq(users.isAdmin, false))),
    db.select({ n: count() }).from(emailSubscriptions).where(gte(emailSubscriptions.confirmedAt, since)),
  ]);
  return { all: all!, audiences, routes, providers, newAlerts: alerts!.n, emailConfirmations: confirmed!.n };
}
