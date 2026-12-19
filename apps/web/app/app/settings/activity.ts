"use server";

import { and, desc, eq, gte } from "drizzle-orm";
import { billingCheckouts, getDb, walletEntries } from "@railor/database";
import { requireSession } from "../../../lib/auth";
import { planName } from "../../../lib/plans";
import { listSavedPairsWithAlerts } from "../../../lib/rate-alerts";
import { canEditFxMonitor } from "../../../lib/workspace-profile";
import { parseWalletRange, walletRangeStart, type WalletRange } from "../../../lib/wallet-options";

async function workspaceSession(expectedId: string) {
  const { organization, user, role } = await requireSession();
  if (!organization || organization.id !== expectedId) throw new Error("Workspace changed");
  return { organization, user, role };
}

export async function loadSettingsAlerts(workspaceId: string) {
  const { organization, user, role } = await workspaceSession(workspaceId);
  const pairs = await listSavedPairsWithAlerts(organization.id, user.id, canEditFxMonitor(organization, role));
  return pairs.sort((a, b) => Number(Boolean(b.alert)) - Number(Boolean(a.alert)));
}

const PAGE_SIZE = 8;

export async function loadTransactions(workspaceId: string, source: "wallet" | "plans", range: WalletRange, page: number) {
  const { organization } = await workspaceSession(workspaceId);
  if (!Number.isSafeInteger(page) || page < 0 || page > 1_000_000) throw new Error("Invalid page");
  const db = await getDb();
  const since = walletRangeStart(parseWalletRange(range));
  const c = billingCheckouts;
  const w = walletEntries;
  // Top-ups already appear in the wallet ledger. Keep plan checkouts separate
  // so a wallet credit is never counted twice or mistaken for a plan payment.
  if (source === "plans") {
    const rows = await db.select({
      id: c.id, createdAt: c.createdAt, status: c.status, plan: c.plan,
      currency: c.currency, trial: c.trial, amountCents: c.amountCents, chargeCents: c.chargeCents, testMode: c.testMode,
    }).from(c).where(and(eq(c.organizationId, organization.id), eq(c.purpose, "plan"), since ? gte(c.createdAt, since) : undefined))
      .orderBy(desc(c.createdAt), desc(c.id)).limit(PAGE_SIZE + 1).offset(page * PAGE_SIZE);
    return {
      more: rows.length > PAGE_SIZE,
      entries: rows.slice(0, PAGE_SIZE).map(row => ({
        id: row.id, createdAt: row.createdAt.toISOString(), status: row.status,
        label: (row.testMode ? "Test · " : "") + (row.plan ? planName(row.plan) + (row.trial ? " trial" : " plan") : "Plan checkout"),
        amountCents: row.trial ? 0 : row.chargeCents ?? row.amountCents,
        ...(row.currency === "INR" ? { currency: row.currency } : {}),
      })),
    };
  }
  const rows = await db.select({
    id: w.id, createdAt: w.createdAt, status: w.status, label: w.label, amountCents: w.amountCents,
  }).from(w).where(and(eq(w.organizationId, organization.id), since ? gte(w.createdAt, since) : undefined))
    .orderBy(desc(w.createdAt), desc(w.seq)).limit(PAGE_SIZE + 1).offset(page * PAGE_SIZE);
  return {
    more: rows.length > PAGE_SIZE,
    entries: rows.slice(0, PAGE_SIZE).map(row => ({ ...row, createdAt: row.createdAt.toISOString() })),
  };
}
