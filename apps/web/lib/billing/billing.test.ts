import { createHmac } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
const geo = vi.hoisted(() => ({ country: "US" }));
vi.mock("next/headers", () => ({ headers: async () => new Headers({ "cf-ipcountry": geo.country }) }));
const directory = mkdtempSync(join(tmpdir(), "railor-billing-"));
process.env.PGLITE_DATA_DIR = directory;
process.env.DATABASE_URL = "";
const database = await import("@railor/database");
const { ensureMigrated, getDb, getDbHandle, organizations, users, organizationEntitlements, billingCheckouts, discountCodes, discountRedemptions, walletBalanceCents, walletHistory, walletTotals } = database;
const { eq } = await import("drizzle-orm");
const { verifyCreemWebhook } = await import("./creem");
const { verifyDodoWebhook } = await import("./dodo");
const { centsToDecimal, decimalToCents, verifyArcWebhook } = await import("./arcpay");
const { activeCardProvider, availableMethods, creemConfig, dodoConfig } = await import("./config");
const { BillingError, handleArcEvent, handleCreemEvent, handleDodoEvent, refreshCheckout, setRenewal, startCheckout } = await import("./service");
const { POST: dodoWebhook } = await import("../../app/api/webhooks/dodo/route");

// Same synthetic signing key as the Dodo test configuration below.
function notifyDodo(type: string, data: Record<string, unknown>) {
  const body = JSON.stringify({ type, data });
  const timestamp = String(Math.floor(Date.now() / 1000));
  const id = "msg_synthetic";
  const signature = createHmac("sha256", "test").update(`${id}.${timestamp}.${body}`).digest("base64");
  return dodoWebhook(new Request("https://railor.test/api/webhooks/dodo", {
    method: "POST", body, headers: {
      "webhook-id": id, "webhook-timestamp": timestamp, "webhook-signature": `v1,${signature}`,
    },
  }));
}

describe("webhook signatures", () => {
  const body = JSON.stringify({ eventType: "checkout.completed", object: { id: "ch_1" } });

  it("checks Creem's hex HMAC of the raw body", () => {
    const good = createHmac("sha256", "creem-secret").update(body).digest("hex");
    expect(verifyCreemWebhook(body, good, "creem-secret")).toBe(true);
    expect(verifyCreemWebhook(body.replace("ch_1", "ch_2"), good, "creem-secret")).toBe(false);
    expect(verifyCreemWebhook(body, good, "other-secret")).toBe(false);
    expect(verifyCreemWebhook(body, null, "creem-secret")).toBe(false);
    expect(verifyCreemWebhook(body, "zz", "creem-secret")).toBe(false);
  });

  it("checks Dodo Payments Standard Webhooks signatures and replay window", () => {
    const rawKey = Buffer.from("dodo-webhook-signing-key-32bytes").toString("base64");
    const secret = `whsec_${rawKey}`;
    const id = "msg_123";
    const ts = String(Math.floor(Date.now() / 1000));
    const sig = createHmac("sha256", Buffer.from(rawKey, "base64")).update(`${id}.${ts}.${body}`).digest("base64");
    const now = Number(ts) * 1000;
    expect(verifyDodoWebhook(body, { id, timestamp: ts, signature: `v1,${sig}` }, secret, now)).toBe(true);
    expect(verifyDodoWebhook(body, { id, timestamp: ts, signature: `v1,invalid v1,${sig}` }, secret, now)).toBe(true);
    expect(verifyDodoWebhook(body.replace("ch_1", "ch_2"), { id, timestamp: ts, signature: `v1,${sig}` }, secret, now)).toBe(false);
    expect(verifyDodoWebhook(body, { id, timestamp: ts, signature: `v1,${sig}` }, "whsec_wrong", now)).toBe(false);
    expect(verifyDodoWebhook(body, { id, timestamp: ts, signature: `v1,${sig}` }, secret, now + 301_000)).toBe(false);
    expect(verifyDodoWebhook(body, { id: null, timestamp: ts, signature: `v1,${sig}` }, secret, now)).toBe(false);
  });

  it("checks ArcPay's hex HMAC of the raw body", () => {
    const good = createHmac("sha256", "arc-secret").update(body).digest("hex");
    expect(verifyArcWebhook(body, good, "arc-secret")).toBe(true);
    expect(verifyArcWebhook(`${body} `, good, "arc-secret")).toBe(false);
    expect(verifyArcWebhook(body, good, "other-secret")).toBe(false);
    expect(verifyArcWebhook(body, "zz", "arc-secret")).toBe(false);
  });

  it("converts between cents and ArcPay's decimal amounts without float drift", () => {
    expect(centsToDecimal(2500)).toBe("25.00");
    expect(centsToDecimal(299)).toBe("2.99");
    expect(decimalToCents("2.99")).toBe(299);
    expect(decimalToCents("29.000000")).toBe(2900);
    expect(decimalToCents(9.99)).toBe(999);
    expect(decimalToCents("1.005")).toBeNull();
    expect(decimalToCents("-1")).toBeNull();
    expect(decimalToCents("abc")).toBeNull();
  });
});

/* -------------------------------------------------------------------------- */
/* Checkout flows against a fake Creem and a fake ArcPay                       */
/* -------------------------------------------------------------------------- */

type Call = { method: string; url: string; body: Record<string, unknown> | null };
let calls: Call[] = [];
let dodoCheckouts: Record<string, Record<string, unknown>> = {};
let dodoPayments: Record<string, Record<string, unknown>> = {};
let dodoSubscriptions: Record<string, Record<string, unknown>> = {};
let dodoRefunds: Record<string, Record<string, unknown>> = {};
let creemCheckouts: Record<string, Record<string, unknown>> = {};
let creemSubscriptions: Record<string, Record<string, unknown>> = {};
let arcPayments: Record<string, Record<string, unknown>> = {};
let sessionCount = 0;

function fakeProviders() {
  return vi.fn(async (input: string | URL, init?: RequestInit) => {
    const url = new URL(String(input));
    const method = init?.method ?? "GET";
    const body = init?.body ? JSON.parse(String(init.body)) as Record<string, unknown> : null;
    calls.push({ method, url: url.toString(), body });
    const json = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status, headers: { "content-type": "application/json" } });
    if (url.hostname === "test.dodopayments.com" || url.hostname === "live.dodopayments.com") {
      if (method === "POST" && url.pathname === "/checkouts") {
        const id = `cks_${++sessionCount}`;
        dodoCheckouts[id] = { id, payment_id: null, payment_status: null, metadata: body!.metadata };
        return json({ session_id: id, checkout_url: `https://checkout.dodopayments.com/${id}` });
      }
      const [, kind, id, action] = url.pathname.split("/");
      if (kind === "checkouts" && id && method === "GET") {
        const found = dodoCheckouts[id];
        return found ? json(found) : json({ error: "not found" }, 404);
      }
      if (kind === "payments" && id && method === "GET") {
        const found = dodoPayments[id];
        return found ? json(found) : json({ error: "not found" }, 404);
      }
      if (kind === "refunds" && id && method === "GET") {
        const found = dodoRefunds[id];
        return found ? json(found) : json({ error: "not found" }, 404);
      }
      if (kind === "subscriptions" && id) {
        const found = dodoSubscriptions[id];
        if (!found) return json({ error: "not found" }, 404);
        if (method === "GET") return json(found);
        if (method === "POST" && action === "change-plan") {
          found.product_id = body!.product_id;
          return json(found);
        }
        if (method === "PATCH") {
          found.cancel_at_next_billing_date = Boolean(body!.cancel_at_next_billing_date);
          return json(found);
        }
      }
      return json({ error: "not found" }, 404);
    }
    if (url.hostname === "test-api.creem.io") {
      if (method === "POST" && url.pathname === "/v1/checkouts") {
        const id = `ch_${++sessionCount}`;
        creemCheckouts[id] = { id, status: "pending", request_id: body!.request_id, product: body!.product_id, metadata: body!.metadata };
        return json({ ...creemCheckouts[id], checkout_url: `https://checkout.creem.io/${id}` });
      }
      if (url.pathname === "/v1/checkouts") {
        const found = creemCheckouts[url.searchParams.get("checkout_id")!];
        return found ? json(found) : json({ error: "not found" }, 404);
      }
      if (url.pathname === "/v1/subscriptions") {
        const found = creemSubscriptions[url.searchParams.get("subscription_id")!];
        return found ? json(found) : json({ error: "not found" }, 404);
      }
      const [, , kind, id, action] = url.pathname.split("/");
      const subscription = kind === "subscriptions" ? creemSubscriptions[id!] : undefined;
      if (subscription && method === "POST") {
        if (action === "upgrade") subscription.product = body!.product_id;
        if (action === "cancel") subscription.status = "scheduled_cancel";
        if (action === "resume") subscription.status = "active";
        return json(subscription);
      }
      return json({ error: "not found" }, 404);
    }
    if (url.hostname === "arcpay.test") {
      if (method === "POST" && url.pathname === "/api/payments/create") {
        const id = `arc_${++sessionCount}`;
        arcPayments[id] = { id, status: "created", amount: body!.amount, currency: "USDC", isTest: true, metadata: body!.metadata };
        return json({ id, status: "created", checkout_url: `https://arcpay.test/checkout/${id}`, amount: Number(body!.amount), currency: "USDC" });
      }
      const id = url.pathname.split("/").pop()!;
      if (arcPayments[id]) return json(arcPayments[id]);
      return json({ error: "Payment not found" }, 404);
    }
    throw new Error(`unexpected request ${method} ${url}`);
  });
}

let orgRow: typeof organizations.$inferSelect;
let userId: string;
const session = (role = "owner") => ({ user: { id: userId, email: "owner@railor.test", name: "Owner", avatarUrl: null, isAdmin: false }, organization: orgRow, role });
const checkoutIdFrom = (redirect: string) => {
  const match = redirect.match(/checkout=([0-9a-f-]{36})/);
  if (match) return match[1]!;
  const sessionId = redirect.split("/").pop()!;
  return sessionId;
};
async function checkoutBySession(sessionId: string) {
  const db = await getDb();
  const [row] = await db.select().from(billingCheckouts).where(eq(billingCheckouts.providerSessionId, sessionId));
  return row!;
}
async function plan() {
  const db = await getDb();
  const [row] = await db.select().from(organizationEntitlements).where(eq(organizationEntitlements.organizationId, orgRow.id));
  return row ?? null;
}

beforeAll(async () => {
  await ensureMigrated();
  const db = await getDb();
  const [created] = await db.insert(users).values({ email: "owner@railor.test" }).returning();
  userId = created!.id;
});
afterAll(async () => {
  await (await getDbHandle()).close?.();
  rmSync(directory, { recursive: true, force: true });
});

beforeEach(async () => {
  calls = []; dodoCheckouts = {}; dodoPayments = {}; dodoSubscriptions = {}; dodoRefunds = {}; creemCheckouts = {}; creemSubscriptions = {}; arcPayments = {};
  geo.country = "US";
  vi.stubEnv("BILLING_COUNTRY_HEADER", "cf-ipcountry");
  vi.stubGlobal("fetch", fakeProviders());
  vi.stubEnv("APP_ORIGIN", "https://railor.test");
  vi.stubEnv("VERCEL_ENV", "");
  vi.stubEnv("DODO_PAYMENTS_API_KEY", "");
  vi.stubEnv("DODO_PAYMENTS_WEBHOOK_KEY", "");
  vi.stubEnv("DODO_PAYMENTS_ENVIRONMENT", "");
  vi.stubEnv("DODO_PRODUCT_PLUS", "");
  vi.stubEnv("DODO_PRODUCT_PRO", "");
  vi.stubEnv("DODO_PRODUCT_BUSINESS", "");
  vi.stubEnv("DODO_PRODUCT_SCALE", "");
  vi.stubEnv("DODO_PRODUCT_TOP_UP", "");
  vi.stubEnv("CREEM_API_KEY", "creem_test_key");
  vi.stubEnv("CREEM_WEBHOOK_SECRET", "creem-secret");
  vi.stubEnv("CREEM_PRODUCT_PLUS", "prod_plus");
  vi.stubEnv("CREEM_PRODUCT_PRO", "prod_pro");
  vi.stubEnv("CREEM_PRODUCT_BUSINESS", "prod_business");
  vi.stubEnv("CREEM_PRODUCT_TOP_UP", "prod_topup");
  vi.stubEnv("CRYPTO_PAYMENTS", "enabled");
  vi.stubEnv("ARCPAY_API_KEY", "sk_arc_test_123");
  vi.stubEnv("ARCPAY_WEBHOOK_SECRET", "arc-secret");
  vi.stubEnv("ARCPAY_BASE_URL", "https://arcpay.test");
  const db = await getDb();
  [orgRow] = await db.insert(organizations).values({ name: "Billing", slug: `billing-${Math.random().toString(36).slice(2, 8)}` }).returning() as [typeof organizations.$inferSelect];
});
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

describe("which ways to pay are on", () => {
  it("offers a method only when its keys and product are set", () => {
    expect(availableMethods("plan", "business")).toMatchObject({ card: true, usdc: true, cardTest: true, usdcTest: true });
    vi.stubEnv("CREEM_PRODUCT_BUSINESS", "");
    vi.stubEnv("ARCPAY_API_KEY", "");
    expect(availableMethods("plan", "business")).toMatchObject({ card: false, usdc: false });
  });

  it("keeps crypto closed until it is switched on, even with ArcPay keys", () => {
    vi.stubEnv("CRYPTO_PAYMENTS", "");
    expect(availableMethods("plan", "business")).toMatchObject({ card: true, usdc: false });
  });

  it("never offers test-mode payments on production unless told to", () => {
    vi.stubEnv("VERCEL_ENV", "production");
    expect(creemConfig()).toBeNull();
    expect(availableMethods("top_up")).toMatchObject({ card: false, usdc: false });
    vi.stubEnv("BILLING_ALLOW_TEST_MODE", "enabled");
    expect(availableMethods("top_up")).toMatchObject({ card: true, usdc: true });
  });
});

/** What Creem reports once a one-time checkout is paid: the priced amount, plus tax on top. */
const paidOrder = (cents: number, transaction: string) => ({ id: `ord_${transaction}`, status: "paid", sub_total: cents, amount: cents, currency: "USD", transaction });
const completeCheckout = (sessionId: string, extra: Record<string, unknown>) => Object.assign(creemCheckouts[sessionId]!, { status: "completed", ...extra });

describe("a card top-up", () => {
  it("opens a Creem checkout for the exact amount and credits the wallet once it reads back as paid", async () => {
    const { redirect } = await startCheckout(session(), { purpose: "top_up", amountCents: 2500, method: "card" });
    expect(redirect).toMatch(/^https:\/\/checkout\.creem\.io\/ch_/);
    const created = calls.find((call) => call.method === "POST" && call.url.endsWith("/v1/checkouts"))!;
    const checkout = await checkoutBySession(checkoutIdFrom(redirect));
    expect(created.body).toMatchObject({
      product_id: "prod_topup",
      custom_price: 2500,
      request_id: checkout.id,
      customer: { email: "owner@railor.test" },
      success_url: `https://railor.test/app/billing/return?checkout=${checkout.id}`,
      metadata: { railor_checkout: checkout.id, railor_org: orgRow.id, railor_purpose: "top_up" },
    });
    expect(calls[0]!.url).not.toContain("creem_test_key");

    // Not paid yet: nothing credited.
    expect((await refreshCheckout(checkout, { force: true })).status).toBe("pending");
    expect(await walletBalanceCents(await getDb(), orgRow.id)).toBe(0);

    completeCheckout(checkout.providerSessionId!, { order: paidOrder(2500, "tran_top") });
    // A webhook and two polls race; the wallet still gets $25 once.
    await Promise.all([
      refreshCheckout(checkout, { force: true }),
      refreshCheckout(checkout, { force: true }),
      handleCreemEvent({ eventType: "checkout.completed", object: { id: checkout.providerSessionId, request_id: checkout.id } }),
    ]);
    const db = await getDb();
    expect(await walletBalanceCents(db, orgRow.id)).toBe(2500);
    const [entry] = await walletHistory(db, orgRow.id);
    expect(entry).toMatchObject({ kind: "top_up", amountCents: 2500, label: "Top-up · card (test)", reference: "tran_top" });
  });

  it("never credits a checkout that Creem ties to someone else", async () => {
    const { redirect } = await startCheckout(session(), { purpose: "top_up", amountCents: 1000, method: "card" });
    const checkout = await checkoutBySession(checkoutIdFrom(redirect));
    completeCheckout(checkout.providerSessionId!, { request_id: "00000000-0000-0000-0000-000000000000", order: paidOrder(1000, "tran_other") });
    expect((await refreshCheckout(checkout, { force: true })).status).toBe("pending");
    expect(await walletBalanceCents(await getDb(), orgRow.id)).toBe(0);
  });

  it("refuses a payment for less than Railor priced, and records an expired checkout", async () => {
    const first = await startCheckout(session(), { purpose: "top_up", amountCents: 5000, method: "card" });
    const cheap = await checkoutBySession(checkoutIdFrom(first.redirect));
    completeCheckout(cheap.providerSessionId!, { order: paidOrder(100, "tran_cheap") });
    expect((await refreshCheckout(cheap, { force: true })).status).toBe("failed");
    const second = await startCheckout(session(), { purpose: "top_up", amountCents: 1000, method: "card" });
    const expired = await checkoutBySession(checkoutIdFrom(second.redirect));
    creemCheckouts[expired.providerSessionId!]!.status = "expired";
    expect(await refreshCheckout(expired, { force: true })).toMatchObject({ status: "failed", failureReason: "The checkout expired before it was paid." });
    expect(await walletBalanceCents(await getDb(), orgRow.id)).toBe(0);
  });

  it("refuses amounts that aren't on the menu, and members who can't manage billing", async () => {
    await expect(startCheckout(session(), { purpose: "top_up", amountCents: 1, method: "card" })).rejects.toMatchObject({ code: "bad_amount" });
    await expect(startCheckout(session("member"), { purpose: "top_up", amountCents: 2500, method: "card" })).rejects.toBeInstanceOf(BillingError);
    expect(calls).toHaveLength(0);
  });
});

describe("a card plan", () => {
  async function subscribe(planId: "plus" | "business") {
    const { redirect } = await startCheckout(session(), { purpose: "plan", plan: planId, method: "card" });
    const checkout = await checkoutBySession(checkoutIdFrom(redirect));
    const subscriptionId = `sub_${checkout.id.slice(0, 6)}`;
    completeCheckout(checkout.providerSessionId!, { order: paidOrder(299, `tran_${checkout.id.slice(0, 6)}`), subscription: { id: subscriptionId } });
    creemSubscriptions[subscriptionId] = { id: subscriptionId, status: "active", product: { id: `prod_${planId}` }, customer: "cust_1", current_period_end_date: "2027-01-01T00:00:00Z", metadata: { railor_checkout: checkout.id, railor_org: orgRow.id } };
    return { checkout, subscriptionId };
  }

  it("subscribes with the plan's product and turns the plan on from the subscription Creem reports", async () => {
    const { checkout } = await subscribe("plus");
    const created = calls.find((call) => call.method === "POST" && call.url.endsWith("/v1/checkouts"))!;
    expect(created.body).toMatchObject({ product_id: "prod_plus" });
    expect(created.body).not.toHaveProperty("custom_price");
    expect(checkout.amountCents).toBe(299);
    await refreshCheckout(checkout, { force: true });
    const row = await plan();
    expect(row).toMatchObject({ plan: "plus", status: "active" });
    expect(row!.validUntil!.toISOString()).toBe("2027-01-03T00:00:00.000Z");
  });

  it("a renewal webhook moves the paid-through date on", async () => {
    const { checkout, subscriptionId } = await subscribe("plus");
    await refreshCheckout(checkout, { force: true });
    creemSubscriptions[subscriptionId]!.current_period_end_date = "2027-02-01T00:00:00Z";
    await handleCreemEvent({ eventType: "subscription.paid", object: { id: subscriptionId } });
    expect((await plan())!.validUntil!.toISOString()).toBe("2027-02-03T00:00:00.000Z");
  });

  it("cancelling schedules the end of renewal and keeps the paid time, and it can be turned back on", async () => {
    const { checkout, subscriptionId } = await subscribe("plus");
    await refreshCheckout(checkout, { force: true });
    await setRenewal(session(), true);
    expect(calls.some((call) => call.url.endsWith(`/v1/subscriptions/${subscriptionId}/cancel`) && call.body?.mode === "scheduled")).toBe(true);
    const db = await getDb();
    expect(await database.currentBillingSubscription(db, orgRow.id)).toMatchObject({ status: "active", cancelAtPeriodEnd: true });
    expect((await plan())!.plan).toBe("plus");
    await setRenewal(session(), false);
    expect(await database.currentBillingSubscription(db, orgRow.id)).toMatchObject({ cancelAtPeriodEnd: false });
  });

  it("sells only Personal and Business", async () => {
    for (const retired of ["pro", "scale"] as const) {
      await expect(startCheckout(session(), { purpose: "plan", plan: retired, method: "card" })).rejects.toMatchObject({ code: "unknown_plan" });
    }
    expect(calls).toHaveLength(0);
  });

  it("switching plans changes the one subscription instead of opening a second", async () => {
    const { checkout, subscriptionId } = await subscribe("plus");
    await refreshCheckout(checkout, { force: true });
    calls = [];
    const { redirect } = await startCheckout(session(), { purpose: "plan", plan: "business", method: "card" });
    expect(redirect).toBe("/app/upgrade?billing=changed");
    expect(calls.some((call) => call.url.endsWith(`/v1/subscriptions/${subscriptionId}/upgrade`) && call.body?.product_id === "prod_business")).toBe(true);
    expect(calls.some((call) => call.url.endsWith("/v1/checkouts") && call.method === "POST")).toBe(false);
    expect((await plan())!.plan).toBe("business");
    await expect(startCheckout(session(), { purpose: "plan", plan: "business", method: "usdc" })).rejects.toMatchObject({ code: "has_subscription" });
  });
});

describe("USDC through ArcPay", () => {
  it("credits a top-up once the payment confirms for the exact amount", async () => {
    const { redirect } = await startCheckout(session(), { purpose: "top_up", amountCents: 5000, method: "usdc" });
    expect(redirect).toMatch(/^\/app\/billing\/return\?checkout=/);
    const db = await getDb();
    const [checkout] = await db.select().from(billingCheckouts).where(eq(billingCheckouts.id, checkoutIdFrom(redirect)));
    const created = calls.find((call) => call.url.endsWith("/api/payments/create"))!;
    expect(created.body).toMatchObject({ amount: "50.00", currency: "USDC", idempotencyKey: checkout!.id });
    expect(JSON.parse(String(created.body!.metadata))).toMatchObject({ railor_checkout: checkout!.id });
    expect(checkout!.checkoutUrl).toBe(`https://arcpay.test/checkout/${checkout!.providerSessionId}`);

    arcPayments[checkout!.providerSessionId!]!.status = "confirmed";
    const body = JSON.stringify({ type: "payment.succeeded", data: { id: checkout!.providerSessionId } });
    await handleArcEvent(JSON.parse(body));
    await handleArcEvent(JSON.parse(body));
    expect(await walletBalanceCents(db, orgRow.id)).toBe(5000);
    expect((await walletHistory(db, orgRow.id))[0]).toMatchObject({ label: "Top-up · USDC (test)" });
  });

  it("refuses a confirmed payment for a different amount", async () => {
    const { redirect } = await startCheckout(session(), { purpose: "top_up", amountCents: 5000, method: "usdc" });
    const db = await getDb();
    const [checkout] = await db.select().from(billingCheckouts).where(eq(billingCheckouts.id, checkoutIdFrom(redirect)));
    Object.assign(arcPayments[checkout!.providerSessionId!]!, { status: "confirmed", amount: "0.50" });
    const after = await refreshCheckout(checkout!, { force: true });
    expect(after.status).toBe("failed");
    expect(await walletBalanceCents(db, orgRow.id)).toBe(0);
  });

  it("a plan paid in USDC runs for one month", async () => {
    const { redirect } = await startCheckout(session(), { purpose: "plan", plan: "business", method: "usdc" });
    const db = await getDb();
    const [checkout] = await db.select().from(billingCheckouts).where(eq(billingCheckouts.id, checkoutIdFrom(redirect)));
    expect(calls.find((call) => call.url.endsWith("/api/payments/create"))!.body).toMatchObject({ amount: "49.00" });
    arcPayments[checkout!.providerSessionId!]!.status = "confirmed";
    const before = Date.now();
    await refreshCheckout(checkout!, { force: true });
    const row = await plan();
    expect(row!.plan).toBe("business");
    const days = (row!.validUntil!.getTime() - before) / 86_400_000;
    expect(days).toBeGreaterThan(27);
    expect(days).toBeLessThan(32);
  });
});

describe("discount codes at checkout", () => {
  async function addCode(values: Partial<typeof discountCodes.$inferInsert> & { code: string }) {
    const db = await getDb();
    const [row] = await db.insert(discountCodes).values({ kind: "percent", percentBps: 5000, appliesTo: "any", ...values }).returning();
    return row!;
  }

  it("charges the discounted price in USDC, credits the full plan and counts the redemption", async () => {
    await addCode({ code: `HALF${sessionCount}` });
    const { redirect } = await startCheckout(session(), { purpose: "plan", plan: "business", method: "usdc", discountCode: `half${sessionCount}` });
    const db = await getDb();
    const [checkout] = await db.select().from(billingCheckouts).where(eq(billingCheckouts.id, checkoutIdFrom(redirect)));
    expect(checkout).toMatchObject({ amountCents: 4900, chargeCents: 2450 });
    expect(calls.find((call) => call.url.endsWith("/api/payments/create"))!.body).toMatchObject({ amount: "24.50" });
    arcPayments[checkout!.providerSessionId!]!.status = "confirmed";
    await refreshCheckout(checkout!, { force: true });
    expect((await plan())!.plan).toBe("business");
    const used = await db.select().from(discountRedemptions).where(eq(discountRedemptions.checkoutId, checkout!.id));
    expect(used).toHaveLength(1);
    expect(used[0]!.discountCents).toBe(2450);
  });

  it("passes the code to Creem for card checkouts once it exists there, and refuses it before", async () => {
    const synced = await addCode({ code: `CARD${sessionCount}`, creemDiscountId: "dis_123" });
    await startCheckout(session(), { purpose: "plan", plan: "plus", method: "card", discountCode: synced.code });
    expect(calls.find((call) => call.url.endsWith("/v1/checkouts"))!.body).toMatchObject({ discount_code: synced.code });
    const usdcOnly = await addCode({ code: `USDC${sessionCount}` });
    await expect(startCheckout(session(), { purpose: "plan", plan: "plus", method: "card", discountCode: usdcOnly.code })).rejects.toMatchObject({ code: "discount_card_unavailable" });
  });

  it("refuses unknown codes, codes for another purchase, and a USDC charge with nothing left to pay", async () => {
    await expect(startCheckout(session(), { purpose: "plan", plan: "business", method: "usdc", discountCode: "NOSUCHCODE" })).rejects.toMatchObject({ code: "discount_invalid" });
    const topUps = await addCode({ code: `TOPUP${sessionCount}`, appliesTo: "top_up" });
    await expect(startCheckout(session(), { purpose: "plan", plan: "business", method: "usdc", discountCode: topUps.code })).rejects.toMatchObject({ code: "discount_not_here" });
    const free = await addCode({ code: `FREE${sessionCount}`, percentBps: 10_000 });
    await expect(startCheckout(session(), { purpose: "plan", plan: "plus", method: "usdc", discountCode: free.code })).rejects.toMatchObject({ code: "discount_too_large" });
  });
});

describe("Dodo Payments card and UPI billing", () => {
  beforeEach(() => {
    vi.stubEnv("DODO_PAYMENTS_API_KEY", "dodo_test_secret");
    vi.stubEnv("DODO_PAYMENTS_WEBHOOK_KEY", "whsec_dGVzdA==");
    vi.stubEnv("DODO_PAYMENTS_ENVIRONMENT", "test_mode");
    vi.stubEnv("DODO_PRODUCT_PLUS", "pdt_plus");
    vi.stubEnv("DODO_PRODUCT_PLUS_IN", "pdt_plus_in");
    vi.stubEnv("DODO_PRODUCT_FREELANCER_IN", "pdt_freelancer_in");
    vi.stubEnv("DODO_PRODUCT_FREELANCER", "pdt_freelancer");
    vi.stubEnv("DODO_PRODUCT_BUSINESS", "pdt_business");
    vi.stubEnv("DODO_PRODUCT_TOP_UP", "pdt_topup");
  });

  it("prefers Dodo Payments when configured and enforces production test-mode guard", () => {
    expect(activeCardProvider()).toBe("dodo");
    expect(availableMethods("plan", "plus")).toMatchObject({ card: true, cardTest: true, cardProvider: "dodo" });
    expect(dodoConfig()?.baseUrl).toBe("https://test.dodopayments.com");

    vi.stubEnv("VERCEL_ENV", "production");
    expect(dodoConfig()).toBeNull();
    vi.stubEnv("DODO_PAYMENTS_ENVIRONMENT", "live_mode");
    expect(dodoConfig()?.baseUrl).toBe("https://live.dodopayments.com");
    expect(dodoConfig()?.testMode).toBe(false);
  });

  it("opens a Dodo checkout for wallet top-up, verifies payment details, and credits once", async () => {
    const { redirect } = await startCheckout(session(), { purpose: "top_up", amountCents: 2500, method: "card" });
    expect(redirect).toMatch(/^https:\/\/checkout\.dodopayments\.com\/cks_/);
    const created = calls.find((call) => call.method === "POST" && call.url === "https://test.dodopayments.com/checkouts")!;
    const checkout = await checkoutBySession(checkoutIdFrom(redirect));
    expect(checkout.provider).toBe("dodo");
    expect(created.body).toMatchObject({
      product_cart: [{ product_id: "pdt_topup", quantity: 1, amount: 2500 }],
      customer: { email: "owner@railor.test", name: "Owner" },
      return_url: `https://railor.test/app/billing/return?checkout=${checkout.id}`,
      cancel_url: "https://railor.test/app/wallet",
      feature_flags: { allow_discount_code: false },
    });

    dodoCheckouts[checkout.providerSessionId!] = { id: checkout.providerSessionId!, payment_id: "pay_dodo_top", payment_status: "succeeded" };
    dodoPayments.pay_dodo_top = {
      payment_id: "pay_dodo_top",
      status: "succeeded",
      total_amount: 2500,
      currency: "USD",
      product_cart: [{ product_id: "pdt_topup", quantity: 1, amount: 2500 }],
      checkout_session_id: checkout.providerSessionId!,
      metadata: { railor_checkout: checkout.id, railor_org: orgRow.id },
    };

    await Promise.all([
      refreshCheckout(checkout, { force: true }),
      handleDodoEvent({ type: "payment.succeeded", data: { checkout_session_id: checkout.providerSessionId, metadata: { railor_checkout: checkout.id } } }),
    ]);

    const db = await getDb();
    expect(await walletBalanceCents(db, orgRow.id)).toBe(2500);
    const [entry] = await walletHistory(db, orgRow.id);
    expect(entry).toMatchObject({ kind: "top_up", amountCents: 2500, label: "Top-up · card (test)", reference: "pay_dodo_top" });
  });

  it("takes credit back when Dodo refunds a top-up, once and never more than it added", async () => {
    const { redirect } = await startCheckout(session(), { purpose: "top_up", amountCents: 2500, method: "card" });
    const checkout = await checkoutBySession(checkoutIdFrom(redirect));
    dodoCheckouts[checkout.providerSessionId!] = { id: checkout.providerSessionId!, payment_id: "pay_back", payment_status: "succeeded" };
    // Paid in rupees: the share refunded is what counts, not the number.
    dodoPayments.pay_back = {
      payment_id: "pay_back",
      status: "succeeded",
      total_amount: 280_000,
      currency: "INR",
      checkout_session_id: checkout.providerSessionId!,
      metadata: { railor_checkout: checkout.id },
    };
    await refreshCheckout(checkout, { force: true });
    dodoRefunds.ref_part = { refund_id: "ref_part", payment_id: "pay_back", status: "succeeded", amount: 112_000, currency: "INR", is_partial: true };
    dodoRefunds.ref_rest = { refund_id: "ref_rest", payment_id: "pay_back", status: "succeeded", amount: 280_000, currency: "INR", is_partial: false };

    const db = await getDb();
    const refund = (id: string) => handleDodoEvent({ type: "refund.succeeded", data: { refund_id: id, payment_id: "pay_back" } });
    await refund("ref_part");
    await refund("ref_part");
    expect(await walletTotals(db, orgRow.id)).toMatchObject({ balanceCents: 1500, addedCents: 1500, usedCents: 0 });
    await refund("ref_rest");
    expect(await walletTotals(db, orgRow.id)).toMatchObject({ balanceCents: 0, addedCents: 0, usedCents: 0 });
  });

  it("refuses an underpaid USD top-up from Dodo Payments", async () => {
    const { redirect } = await startCheckout(session(), { purpose: "top_up", amountCents: 5000, method: "card" });
    const checkout = await checkoutBySession(checkoutIdFrom(redirect));
    dodoCheckouts[checkout.providerSessionId!] = { id: checkout.providerSessionId!, payment_id: "pay_short", payment_status: "succeeded" };
    dodoPayments.pay_short = {
      payment_id: "pay_short",
      status: "succeeded",
      total_amount: 100,
      currency: "USD",
      checkout_session_id: checkout.providerSessionId!,
      metadata: { railor_checkout: checkout.id },
    };
    expect((await refreshCheckout(checkout, { force: true })).status).toBe("failed");
    expect(await walletBalanceCents(await getDb(), orgRow.id)).toBe(0);
  });

  it("refuses a top-up in another currency that settled far below the credit", async () => {
    const { redirect } = await startCheckout(session(), { purpose: "top_up", amountCents: 5000, method: "card" });
    const checkout = await checkoutBySession(checkoutIdFrom(redirect));
    dodoCheckouts[checkout.providerSessionId!] = { id: checkout.providerSessionId!, payment_id: "pay_short", payment_status: "succeeded" };
    dodoPayments.pay_short = {
      payment_id: "pay_short",
      status: "succeeded",
      total_amount: 100,
      currency: "INR", settlement_currency: "USD", settlement_amount: 400,
      checkout_session_id: checkout.providerSessionId!,
      metadata: { railor_checkout: checkout.id },
    };
    expect((await refreshCheckout(checkout, { force: true })).status).toBe("failed");
    expect(await walletBalanceCents(await getDb(), orgRow.id)).toBe(0);
  });

  it("retries early and unavailable Dodo payment reads, then activates once without a browser return", async () => {
    geo.country = "US";
    const { redirect } = await startCheckout(session(), { purpose: "plan", plan: "plus", method: "card" });
    const checkout = await checkoutBySession(checkoutIdFrom(redirect));
    const id = checkout.providerSessionId!;
    const payment = { checkout_session_id: id, payment_id: "pay_async" };
    dodoSubscriptions.sub_async = {
      subscription_id: "sub_async", product_id: "pdt_plus", status: "active",
      next_billing_date: new Date(Date.now() + 30 * 86_400_000).toISOString(),
      metadata: { railor_checkout: checkout.id, railor_org: orgRow.id },
    };
    const deliver = () => notifyDodo("payment.succeeded", payment);
    // The provider may publish the event before the checkout has its payment ID.
    expect((await notifyDodo("subscription.active", { subscription_id: "sub_async" })).status).toBe(500);
    expect((await deliver()).status).toBe(500);
    dodoCheckouts[id] = { id, ...payment, payment_status: "succeeded" };
    // Payment details aren't available from the provider yet.
    expect((await deliver()).status).toBe(500);
    expect(await plan()).toBeNull();
    expect((await checkoutBySession(id)).status).toBe("pending");
    dodoPayments.pay_async = { ...payment, status: "succeeded", total_amount: 299, currency: "USD", subscription_id: "sub_async" };
    expect((await deliver()).status).toBe(200);
    expect((await deliver()).status).toBe(200);
    expect((await checkoutBySession(id)).status).toBe("paid");
    expect(await plan()).toMatchObject({ plan: "plus", status: "active" });
    expect(await walletBalanceCents(await getDb(), orgRow.id)).toBe(200);
    await setRenewal(session(), true);
    expect(await database.currentBillingSubscription(await getDb(), orgRow.id)).toMatchObject({ cancelAtPeriodEnd: true });
  });

  it("handles Dodo subscription activation, renewal, plan switch, cancel, resume, and discount codes", async () => {
    const db = await getDb();
    const [dodoCode] = await db.insert(discountCodes).values({
      code: `DODO${sessionCount}`,
      kind: "percent",
      percentBps: 2000,
      appliesTo: "plan",
      dodoDiscountId: "disc_dodo_1",
    }).returning();

    const { redirect } = await startCheckout(session(), { purpose: "plan", plan: "plus", method: "card", discountCode: dodoCode!.code });
    const created = calls.find((call) => call.method === "POST" && call.url === "https://test.dodopayments.com/checkouts")!;
    expect(created.body).toMatchObject({ discount_codes: [dodoCode!.code] });

    const checkout = await checkoutBySession(checkoutIdFrom(redirect));
    const subId = `sub_dodo_${checkout.id.slice(0, 6)}`;
    dodoCheckouts[checkout.providerSessionId!] = { id: checkout.providerSessionId!, payment_id: "pay_sub_1", payment_status: "succeeded", subscription_id: subId };
    dodoPayments.pay_sub_1 = {
      payment_id: "pay_sub_1",
      status: "succeeded",
      total_amount: 239,
      currency: "USD",
      checkout_session_id: checkout.providerSessionId!,
      subscription_id: subId,
      metadata: { railor_checkout: checkout.id, railor_org: orgRow.id },
    };
    dodoSubscriptions[subId] = {
      subscription_id: subId,
      status: "active",
      product_id: "pdt_plus",
      next_billing_date: "2027-01-01T00:00:00Z",
      cancel_at_next_billing_date: false,
      customer: { customer_id: "cus_dodo_1" },
      metadata: { railor_checkout: checkout.id, railor_org: orgRow.id },
    };

    await refreshCheckout(checkout, { force: true });
    expect(await plan()).toMatchObject({ plan: "plus", status: "active", activationReference: `dodo:${subId}` });

    // Renewal advances paid-through date.
    dodoSubscriptions[subId]!.next_billing_date = "2027-02-01T00:00:00Z";
    await handleDodoEvent({ type: "subscription.renewed", data: { subscription_id: subId } });
    expect((await plan())!.validUntil!.toISOString()).toBe("2027-02-03T00:00:00.000Z");

    // Switching plans calls Dodo's change-plan endpoint instead of opening a second checkout.
    calls = [];
    const switched = await startCheckout(session(), { purpose: "plan", plan: "business", method: "card" });
    expect(switched.redirect).toBe("/app/upgrade?billing=changed");
    expect(calls.some((c) => c.method === "POST" && c.url.endsWith(`/subscriptions/${subId}/change-plan`) && c.body?.product_id === "pdt_business")).toBe(true);
    expect((await plan())!.plan).toBe("business");

    // Cancel and resume renewal via PATCH /subscriptions/{id}.
    await setRenewal(session(), true);
    expect(await database.currentBillingSubscription(db, orgRow.id)).toMatchObject({ provider: "dodo", status: "active", cancelAtPeriodEnd: true });
    await setRenewal(session(), false);
    expect(await database.currentBillingSubscription(db, orgRow.id)).toMatchObject({ provider: "dodo", cancelAtPeriodEnd: false });
  });

  it.each([
    ["IN", "plus", "INR", 9900, 90, "pdt_plus_in"],
    ["IN", "freelancer", "INR", 29900, 300, "pdt_freelancer_in"],
    ["GB", "plus", "USD", 299, 200, "pdt_plus"],
    ["", "freelancer", "USD", 699, 500, "pdt_freelancer"],
    ["IN", "business", "USD", 4900, 900, "pdt_business"],
  ] as const)("quotes %s %s and grants the correct allowance once", async (country, tier, currency, price, credits, product) => {
    geo.country = country;
    const request = { purpose: "plan", plan: tier, method: "card", displayedCurrency: currency } as const;
    const checkout = await checkoutBySession(checkoutIdFrom((await startCheckout(session(), request)).redirect));
    expect(checkout).toMatchObject({ amountCents: price, currency, trial: false });
    expect(calls[0]!.body).not.toHaveProperty("subscription_data");
    expect(calls[0]!.body).not.toHaveProperty("allowed_payment_method_types");
    expect(await plan()).toBeNull();
    expect(await walletBalanceCents(await getDb(), orgRow.id)).toBe(0);
    expect(calls[0]!.body).toMatchObject({ billing_currency: currency, product_cart: [{ product_id: product }] });
    const sub = `sub_${checkout.id}`;
    dodoCheckouts[checkout.providerSessionId!] = { payment_id: "pay_plan", payment_status: "succeeded" };
    dodoPayments.pay_plan = { payment_id: "pay_plan", status: "succeeded", currency, total_amount: price, checkout_session_id: checkout.providerSessionId, subscription_id: sub };
    const end = new Date(Date.now() + 30 * 86_400_000).toISOString();
    dodoSubscriptions[sub] = { subscription_id: sub, product_id: product, status: "active", next_billing_date: end };
    await refreshCheckout(checkout, { force: true });
    geo.country = country === "IN" ? "GB" : "IN";
    await handleDodoEvent({ type: "subscription.renewed", data: { subscription_id: sub } });
    expect(await walletBalanceCents(await getDb(), orgRow.id)).toBe(credits);
    expect(await plan()).toMatchObject({ plan: tier });
  });

  it.each(["plus", "freelancer", "business"])("rejects an obsolete %s trial form without creating a paid checkout", async (plan) => {
    await expect(startCheckout(session(), { purpose: "plan", plan, method: "card", trial: true }))
      .rejects.toMatchObject({ code: "trial_unavailable" });
    expect(calls).toHaveLength(0);
    expect(await database.recentBillingCheckouts(await getDb(), orgRow.id)).toEqual([]);
  });

  it("does not silently fall back to USD for Indian plans", async () => {
    geo.country = "IN";
    const request = { purpose: "plan", plan: "plus", method: "card" } as const;
    await expect(startCheckout(session(), { ...request, displayedCurrency: "USD" })).rejects.toMatchObject({ code: "price_changed" });
    vi.stubEnv("DODO_PRODUCT_PLUS_IN", "");
    await expect(startCheckout(session(), request)).rejects.toMatchObject({ code: "method_unavailable" });
    expect(calls).toHaveLength(0);
  });

  it("honors an existing trial, including cancellation, without opening a new checkout", async () => {
    const db = await getDb();
    const [checkout] = await db.insert(billingCheckouts).values({
      organizationId: orgRow.id, userId, provider: "dodo", purpose: "plan", plan: "freelancer",
      currency: "INR", amountCents: 29900, trial: true, testMode: true, providerSessionId: "cks_legacy_trial",
    }).returning();
    if (!checkout) throw new Error("Missing legacy checkout fixture");
    expect(await plan()).toBeNull();
    const sub = `sub_${checkout.id}`;
    const end = new Date(Date.now() + 86_400_000);
    const event = { type: "subscription.active", data: { subscription_id: sub } };
    dodoSubscriptions[sub] = {
      subscription_id: sub, product_id: "pdt_freelancer_in", status: "active", currency: "INR",
      recurring_pre_tax_amount: 29900, has_payment_method: false, trial_period_days: 1, next_billing_date: end.toISOString(),
      metadata: { railor_checkout: checkout.id, railor_org: orgRow.id },
    };
    await handleDodoEvent(event);
    expect(await plan()).toBeNull();
    dodoSubscriptions[sub]!.has_payment_method = true;
    await handleDodoEvent(event);
    await handleDodoEvent(event);
    expect(await plan()).toMatchObject({ plan: "freelancer", activationReference: "trial", validUntil: end });
    await setRenewal(session(), true);
    expect((await database.currentBillingSubscription(db, orgRow.id))?.cancelAtPeriodEnd).toBe(true);
    expect(await walletBalanceCents(db, orgRow.id)).toBe(0);
    await setRenewal(session(), false);
    dodoSubscriptions[sub]!.status = "on_hold";
    await handleDodoEvent(event);
    expect(await walletBalanceCents(db, orgRow.id)).toBe(0);
    dodoSubscriptions[sub]!.status = "active";
    dodoSubscriptions[sub]!.next_billing_date = new Date(end.getTime() + 30 * 86_400_000).toISOString();
    await handleDodoEvent({ ...event, type: "subscription.renewed" });
    expect(await walletBalanceCents(db, orgRow.id)).toBe(0);
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      vi.setSystemTime(end.getTime() + 1000);
      await handleDodoEvent({ ...event, type: "subscription.renewed" });
      await handleDodoEvent({ ...event, type: "subscription.renewed" });
      expect(await walletBalanceCents(db, orgRow.id)).toBe(300);
    } finally { vi.useRealTimers(); }
  });
});
