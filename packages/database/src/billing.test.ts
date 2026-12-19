/**
 * Billing records against a throwaway in-memory PGlite with every migration
 * applied. Run: pnpm --filter @railor/database test
 */
import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { eq } from "drizzle-orm";
import type { RailorDb } from "./client.js";
import * as schema from "./schema.js";
import {
  SUBSCRIPTION_GRACE_MS,
  addMonthsUtc,
  applyPlanPeriod,
  attachCheckoutSession,
  createBillingCheckout,
  currentBillingSubscription,
  findBillingSubscription,
  findCheckoutBySession,
  noteCheckoutChecked,
  settleBillingCheckout,
  syncBillingSubscription,
} from "./billing.js";
import { appendWalletEntry, debitWalletUsage, refundWalletUsage, walletTotals, walletBalanceCents, walletHistory } from "./wallet.js";

const migrationsFolder = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "drizzle");
const client = new PGlite();
const db = drizzle(client, { schema }) as unknown as RailorDb;
const NOW = new Date("2026-11-25T10:00:00Z");
const DAY = 86_400_000;

async function org(name: string) {
  const [row] = await db.insert(schema.organizations).values({ name, slug: `${name.toLowerCase().replace(/\W+/g, "-")}-${Math.random().toString(36).slice(2, 8)}` }).returning();
  return row!.id;
}
async function entitlement(organizationId: string) {
  const [row] = await db.select().from(schema.organizationEntitlements).where(eq(schema.organizationEntitlements.organizationId, organizationId)).limit(1);
  return row ?? null;
}

before(async () => { await migrate(db as never, { migrationsFolder }); });
after(async () => { await client.close(); });

describe("calendar months", () => {
  it("keeps the day and clamps to the end of a shorter month", () => {
    assert.equal(addMonthsUtc(new Date("2026-11-25T10:00:00Z"), 1).toISOString(), "2026-12-25T10:00:00.000Z");
    assert.equal(addMonthsUtc(new Date("2027-01-31T00:00:00Z"), 1).toISOString(), "2027-02-28T00:00:00.000Z");
    assert.equal(addMonthsUtc(new Date("2026-12-15T00:00:00Z"), 1).toISOString(), "2027-01-15T00:00:00.000Z");
  });
});

describe("wallet top-up checkouts", () => {
  it("credits the priced amount once, however many times it is settled", async () => {
    const o = await org("Top up once");
    const checkout = await createBillingCheckout(db, { organizationId: o, userId: null, provider: "creem", purpose: "top_up", amountCents: 2500, testMode: true });
    await attachCheckoutSession(db, checkout.id, { providerSessionId: "cks_once", checkoutUrl: "https://checkout.creem.io/cks_once" });
    assert.equal((await findCheckoutBySession(db, "creem", "cks_once"))?.id, checkout.id);
    const settle = () => settleBillingCheckout(db, { checkoutId: checkout.id, providerPaymentId: "pay_1", effect: { kind: "top_up", label: "Top-up · card" }, now: NOW });
    const results = await Promise.all([settle(), settle(), settle()]);
    assert.equal(results.filter((r) => r.settled).length, 1);
    assert.equal((await settle()).settled, false);
    assert.equal(await walletBalanceCents(db, o), 2500);
    const [entry] = await walletHistory(db, o);
    assert.equal(entry!.kind, "top_up");
    assert.equal(entry!.label, "Top-up · card");
    assert.equal(entry!.reference, "pay_1");
  });

  it("can settle after a failed attempt, but a failure never un-pays a paid checkout", async () => {
    const o = await org("Failed then paid");
    const checkout = await createBillingCheckout(db, { organizationId: o, userId: null, provider: "arcpay", purpose: "top_up", amountCents: 1000, testMode: false });
    await noteCheckoutChecked(db, checkout.id, { failed: "Card declined", now: NOW });
    assert.equal((await settleBillingCheckout(db, { checkoutId: checkout.id, providerPaymentId: "arc_1", effect: { kind: "top_up", label: "Top-up · USDC" }, now: NOW })).settled, true);
    await noteCheckoutChecked(db, checkout.id, { failed: "late failure", now: NOW });
    const [row] = await db.select().from(schema.billingCheckouts).where(eq(schema.billingCheckouts.id, checkout.id));
    assert.equal(row!.status, "paid");
    assert.equal(row!.failureReason, null);
  });

  it("rejects a plan checkout with no plan and a top-up of nothing", async () => {
    const o = await org("Bad checkouts");
    await assert.rejects(createBillingCheckout(db, { organizationId: o, userId: null, provider: "creem", purpose: "plan", amountCents: 999, testMode: true }));
    await assert.rejects(createBillingCheckout(db, { organizationId: o, userId: null, provider: "creem", purpose: "top_up", amountCents: 0, testMode: true }));
  });
});

describe("plan checkouts", () => {
  it("a USDC month starts now, and a second month on the same plan adds to the first", async () => {
    const o = await org("Month by month");
    const first = await createBillingCheckout(db, { organizationId: o, userId: null, provider: "arcpay", purpose: "plan", plan: "pro", amountCents: 999, testMode: false });
    const a = await settleBillingCheckout(db, { checkoutId: first.id, providerPaymentId: "arc_a", effect: { kind: "plan_month" }, now: NOW });
    assert.equal(a.settled && a.plan?.applied && a.plan.validUntil.toISOString(), "2026-12-25T10:00:00.000Z");
    const second = await createBillingCheckout(db, { organizationId: o, userId: null, provider: "arcpay", purpose: "plan", plan: "pro", amountCents: 999, testMode: false });
    await settleBillingCheckout(db, { checkoutId: second.id, providerPaymentId: "arc_b", effect: { kind: "plan_month" }, now: new Date(NOW.getTime() + 3 * DAY) });
    const row = await entitlement(o);
    assert.equal(row!.plan, "pro");
    assert.equal(row!.validUntil!.toISOString(), "2027-01-25T10:00:00.000Z");
    assert.equal(row!.validFrom.toISOString(), NOW.toISOString());
    assert.equal(row!.activationReference, "arcpay:arc_b");
  });

  it("never replaces a Founding plan", async () => {
    const o = await org("Founder");
    await db.insert(schema.organizationEntitlements).values({ organizationId: o, plan: "founding", validFrom: new Date(NOW.getTime() - DAY), validUntil: new Date(NOW.getTime() + 300 * DAY) });
    const result = await applyPlanPeriod(db, { organizationId: o, plan: "plus", period: { mode: "extend", months: 1 }, reference: "arcpay:x", now: NOW });
    assert.deepEqual(result, { applied: false, reason: "founding" });
    assert.equal((await entitlement(o))!.plan, "founding");
  });
});

describe("card subscriptions", () => {
  const periodEnd = new Date("2026-12-25T10:00:00Z");
  const snapshot = (organizationId: string, over: Partial<Parameters<typeof syncBillingSubscription>[1]> = {}) => ({
    organizationId,
    providerSubscriptionId: `sub_${organizationId.slice(0, 8)}`,
    providerCustomerId: "cus_1",
    plan: "plus" as const,
    status: "active",
    currentPeriodEnd: periodEnd,
    cancelAtPeriodEnd: false,
    testMode: true,
    ...over,
  });

  it("a paid subscription checkout turns the plan on through its period plus a short grace", async () => {
    const o = await org("Card sub");
    const checkout = await createBillingCheckout(db, { organizationId: o, userId: null, provider: "creem", purpose: "plan", plan: "plus", amountCents: 299, testMode: true });
    const { organizationId: _, ...sub } = snapshot(o);
    const result = await settleBillingCheckout(db, { checkoutId: checkout.id, providerPaymentId: "pay_sub", effect: { kind: "subscription", subscription: sub }, now: NOW });
    assert.equal(result.settled, true);
    const row = await entitlement(o);
    assert.equal(row!.plan, "plus");
    assert.equal(row!.validUntil!.getTime(), periodEnd.getTime() + SUBSCRIPTION_GRACE_MS);
    assert.equal(row!.activationReference, `creem:${sub.providerSubscriptionId}`);
    const current = await currentBillingSubscription(db, o, NOW);
    assert.equal(current?.providerSubscriptionId, sub.providerSubscriptionId);
    const [paid] = await db.select().from(schema.billingCheckouts).where(eq(schema.billingCheckouts.id, checkout.id));
    assert.equal(paid!.providerSubscriptionId, sub.providerSubscriptionId);
  });

  it("a renewal moves the period on; a cancellation keeps the time already paid for", async () => {
    const o = await org("Renew then cancel");
    await syncBillingSubscription(db, snapshot(o), NOW);
    const nextEnd = new Date("2027-01-25T10:00:00Z");
    await syncBillingSubscription(db, snapshot(o, { currentPeriodEnd: nextEnd }), new Date("2026-12-25T10:05:00Z"));
    assert.equal((await entitlement(o))!.validUntil!.getTime(), nextEnd.getTime() + SUBSCRIPTION_GRACE_MS);
    await syncBillingSubscription(db, snapshot(o, { status: "cancelled", currentPeriodEnd: nextEnd, cancelAtPeriodEnd: true }), new Date("2026-12-30T00:00:00Z"));
    assert.equal((await entitlement(o))!.validUntil!.getTime(), nextEnd.getTime() + SUBSCRIPTION_GRACE_MS);
    assert.equal(await currentBillingSubscription(db, o, new Date("2026-12-30T00:00:00Z")), null);
  });

  it("an old event replayed late never shortens the paid period", async () => {
    const o = await org("Replay");
    await syncBillingSubscription(db, snapshot(o, { currentPeriodEnd: new Date("2027-01-25T10:00:00Z") }), NOW);
    await syncBillingSubscription(db, snapshot(o, { currentPeriodEnd: periodEnd }), NOW);
    assert.equal((await entitlement(o))!.validUntil!.toISOString(), new Date(new Date("2027-01-25T10:00:00Z").getTime() + SUBSCRIPTION_GRACE_MS).toISOString());
  });

  it("a plan change moves the workspace to the new plan", async () => {
    const o = await org("Upgrade");
    await syncBillingSubscription(db, snapshot(o), NOW);
    await syncBillingSubscription(db, snapshot(o, { plan: "business" }), new Date(NOW.getTime() + DAY));
    assert.equal((await entitlement(o))!.plan, "business");
  });

  it("a subscription stays with the workspace it was first recorded for", async () => {
    const owner = await org("Owner");
    const other = await org("Other");
    await syncBillingSubscription(db, snapshot(owner, { providerSubscriptionId: "sub_shared" }), NOW);
    const result = await syncBillingSubscription(db, snapshot(other, { providerSubscriptionId: "sub_shared", plan: "business" }), NOW);
    assert.equal(result, null);
    assert.equal(await entitlement(other), null);
    const [kept] = await db.select().from(schema.billingSubscriptions).where(eq(schema.billingSubscriptions.providerSubscriptionId, "sub_shared"));
    assert.equal(kept!.organizationId, owner);
    assert.equal(kept!.plan, "plus");
  });

  it("tracks Dodo Payments subscriptions under provider dodo independently from Creem", async () => {
    const o = await org("Dodo sub");
    const checkout = await createBillingCheckout(db, { organizationId: o, userId: null, provider: "dodo", purpose: "plan", plan: "business", amountCents: 4900, testMode: true });
    const { organizationId: _, ...sub } = snapshot(o, { provider: "dodo", plan: "business", providerSubscriptionId: "sub_dodo_1" });
    const settled = await settleBillingCheckout(db, { checkoutId: checkout.id, providerPaymentId: "pay_dodo_1", effect: { kind: "subscription", subscription: sub }, now: NOW });
    assert.equal(settled.settled, true);
    const row = await entitlement(o);
    assert.equal(row!.plan, "business");
    assert.equal(row!.activationReference, "dodo:sub_dodo_1");
    assert.equal((await findBillingSubscription(db, "sub_dodo_1", "dodo"))?.organizationId, o);
    assert.equal(await findBillingSubscription(db, "sub_dodo_1", "creem"), null);
    assert.equal((await currentBillingSubscription(db, o, NOW))?.provider, "dodo");
  });
});

describe("monthly credits", () => {
  it("spends expiring funds first, preserves top-ups, and restores each part of a mixed refund", async () => {
    const organizationId = await org("Allowance");
    const end = new Date(Date.now() + DAY);
    await appendWalletEntry(db, { organizationId, kind: "top_up", amountCents: 500, label: "Refill", idempotencyKey: "refill" });
    const snapshot = { organizationId, provider: "dodo", plan: "plus", currency: "INR", status: "active",
      providerSubscriptionId: "sub_allowance", providerCustomerId: null, currentPeriodEnd: end, cancelAtPeriodEnd: false, testMode: true } as const;
    await syncBillingSubscription(db, snapshot);
    await syncBillingSubscription(db, snapshot);
    const debit = (amountCents: number, key: string) => debitWalletUsage(db, { organizationId, amountCents, label: "Answer", reference: key, idempotencyKey: `usage:${key}` });
    assert.equal(await walletBalanceCents(db, organizationId), 590);
    await debit(29, "first");
    assert.equal((await walletTotals(db, organizationId, end)).balanceCents, 500);
    await debit(100, "mixed");
    assert.equal(await walletBalanceCents(db, organizationId), 461);
    await refundWalletUsage(db, organizationId, "usage:mixed");
    await refundWalletUsage(db, organizationId, "usage:mixed");
    assert.equal(await walletBalanceCents(db, organizationId), 561);
    assert.equal((await walletTotals(db, organizationId, end)).balanceCents, 500);
    await syncBillingSubscription(db, { ...snapshot, currentPeriodEnd: new Date(end.getTime() + DAY * 30) }, end);
    assert.equal((await walletTotals(db, organizationId, end)).balanceCents, 590);
  });
});

it("preserves existing USD records and can recover a populated pre-0055 backup", async () => {
  const before = new PGlite();
  const sql = (tag: string) => readFileSync(path.join(migrationsFolder, `${tag}.sql`), "utf8");
  const journal = JSON.parse(readFileSync(path.join(migrationsFolder, "meta", "_journal.json"), "utf8"));
  const counts = async (pg: PGlite) => (await pg.query(`select
    (select count(*)::int from billing_checkouts) as checkouts,
    (select count(*)::int from billing_subscriptions) as subscriptions,
    (select count(*)::int from organization_entitlements) as entitlements,
    (select sum(amount_cents)::int from wallet_entries) as credit`)).rows;
  let backup: Blob;
  try {
    for (const { tag, idx } of journal.entries) if (idx < 55) await before.exec(sql(tag));
    await before.exec(`insert into organizations(name,slug) values ('Synthetic workspace','migration-check');
      insert into billing_checkouts(organization_id,provider,purpose,plan,amount_cents,status)
        select id,'dodo','plan','plus',299,'paid' from organizations;
      insert into billing_subscriptions(organization_id,provider,provider_subscription_id,plan,status)
        select id,'dodo','synthetic-sub','plus','active' from organizations;
      insert into organization_entitlements(organization_id,plan) select id,'plus' from organizations;
      insert into wallet_entries(organization_id,kind,amount_cents,label,idempotency_key)
        select id,'top_up',500,'Example top-up','synthetic-credit' from organizations;`);
    const original = await counts(before);
    assert.deepEqual(original, [{ checkouts: 1, subscriptions: 1, entitlements: 1, credit: 500 }]);
    backup = await before.dumpDataDir();
    await before.exec(sql("0055_regional_plans"));
    assert.deepEqual(await counts(before), original);
    assert.deepEqual((await before.query("select currency,trial from billing_checkouts")).rows, [{ currency: "USD", trial: false }]);
  } finally { await before.close(); }
  const restored = new PGlite({ loadDataDir: backup });
  try {
    assert.deepEqual(await counts(restored), [{ checkouts: 1, subscriptions: 1, entitlements: 1, credit: 500 }]);
    await restored.exec(sql("0055_regional_plans"));
    assert.deepEqual((await restored.query("select currency,trial_ends_at from billing_subscriptions")).rows, [{ currency: "USD", trial_ends_at: null }]);
  } finally { await restored.close(); }
});
