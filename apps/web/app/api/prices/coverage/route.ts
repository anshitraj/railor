import { and, countDistinct, eq, gt, gte, inArray, lte, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb, quoteSnapshots as quotes } from "@railor/database";
import { getSession } from "../../../../lib/auth";
import { cached } from "../../../../lib/cache";
import { currencies, validRoute } from "../../../../lib/fx-insights";
import { defaultAmountForCurrency } from "../../../../lib/price-destination";

const query = z.object({
  profile: z.enum(["personal","business","freelancer"]),
  days: z.enum(["7","30","90"]),
  basis: z.enum(["live_public","published"]),
});

const amounts = [...new Set(currencies.map(defaultAmountForCurrency))].map(n => n.toFixed(2));

/** Aggregate standard tickets only. Never publish arbitrary amounts entered by other customers. */
async function coverage({ profile, days, basis }: z.infer<typeof query>, today: string) {
  const since = new Date(Date.parse(today) - (Number(days) - 1) * 86400000).toISOString().slice(0, 10);
  const db = await getDb();
  const providers = countDistinct(sql`regexp_replace(lower(${quotes.providerSlug}), '^market:', '')`);
  const grouped = await db.select({
    from: quotes.sourceCurrency, to: quotes.destinationCurrency, amount: quotes.amount,
    date: quotes.observedOn, providers,
  }).from(quotes).where(and(
    gte(quotes.observedOn, since), lte(quotes.observedOn, today), eq(quotes.profile, profile),
    eq(quotes.basis, basis), gt(quotes.recipientAmount, "0"), inArray(quotes.amount, amounts),
  )).groupBy(quotes.sourceCurrency, quotes.destinationCurrency, quotes.amount, quotes.observedOn)
    .having(gt(providers, 1)).orderBy(quotes.observedOn);
  const routes = new Map<string, {
    from: string; to: string; amount: number; days: number; last: string; providers: number;
  }>();
  for (const row of grouped) {
    const { from, to, providers, date } = row;
    const amount = Number(row.amount);
    if (amount !== defaultAmountForCurrency(from) || !validRoute({ from, to, amount })) continue;
    const key = from + to;
    routes.set(key, { from, to, amount, providers, last: date, days: (routes.get(key)?.days ?? 0) + 1 });
  }
  return [...routes.values()].sort((a,b) => b.last.localeCompare(a.last) || b.days-a.days || b.providers-a.providers ||
    (a.from+a.to).localeCompare(b.from+b.to));
}

export async function GET(request: Request) {
  if (!(await getSession())?.organization) return Response.json({ error: "Sign in first." }, { status: 401 });
  const parsed = query.safeParse(Object.fromEntries(new URL(request.url).searchParams));
  if (!parsed.success) return Response.json({ error: "Invalid coverage filters." }, { status: 400 });
  const { profile, days, basis } = parsed.data;
  const today = new Date().toISOString().slice(0,10);
  try {
    const rows = await cached(["coverage-v1", today, profile, days, basis].join(":"), 300_000, () => coverage(parsed.data, today));
    return Response.json(rows, { headers: { "Cache-Control": "private, max-age=60" } });
  } catch {
    return Response.json({ error: "Coverage unavailable." }, { status: 503 });
  }
}
