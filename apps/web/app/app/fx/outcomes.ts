"use server";

import { and, eq, gte, lte, sql } from "drizzle-orm";
import { getDb, freelancerReceipts as receipts } from "@railor/database";
import { hasApprovedBusinessAccess } from "../../../lib/workspace-profile";
import { requireSession } from "../../../lib/auth";
import { currencies, type WindowDays } from "../../../lib/fx-insights";

// Only summarized, self-reported receipts from the current workspace. Never sent to the public widget.
export async function receiptTotals(from: string, to: string, days: WindowDays) {
  const { organization } = await requireSession();
  if (!organization || !hasApprovedBusinessAccess(organization) || !currencies.includes(from) || !currencies.includes(to) || ![7,30,90].includes(days)) return null;
  const now = Date.now();
  const iso = (t: number) => new Date(t).toISOString().slice(0,10);
  const [totals] = await (await getDb()).select({
    count: sql<number>`count(*)::int`,
    sent: sql<string>`sum(${receipts.sourceAmount})`,
    received: sql<string>`sum(${receipts.settlementAmount})`
  }).from(receipts).where(and(eq(receipts.organizationId, organization.id), eq(receipts.sourceCurrency, from),
    eq(receipts.settlementCurrency,to), gte(receipts.receivedDate, iso(now-(days-1)*86400000)), lte(receipts.receivedDate,iso(now))));
  return totals ? { count: totals.count, sent: Number(totals.sent), received: Number(totals.received) } : null;
}
