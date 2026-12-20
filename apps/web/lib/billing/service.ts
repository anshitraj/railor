import "server-only";
/**
 * Paying Railor: plans and wallet top-ups by card / UPI (Dodo Payments when
 * configured, or Creem), and later by USDC (ArcPay, switched off until crypto
 * payments open).
 *
 * Railor never takes a provider's word from a redirect or a webhook body.
 * Both only say which checkout to look at; Railor then reads the payment (and,
 * for a card plan, the subscription) back from the provider's API with its own
 * key and applies it through `settleBillingCheckout`, which credits once.
 */
import {
  attachCheckoutSession,
  checkDiscountCode,
  createBillingCheckout,
  currentBillingSubscription,
  findBillingSubscription,
  findCheckoutBySession,
  getBillingCheckout,
  getDb,
  noteCheckoutChecked,
  priceWithDiscount,
  settleBillingCheckout,
  findCheckoutByPayment,
  takeBackTopUp,
  syncBillingSubscription,
  type BillingCheckout,
  type BillingPlan,
  type SubscriptionSnapshot,
} from "@railor/database";
import type { SessionContext } from "../auth";
import { settleAndNotify } from "./confirm-plan";
import { getEntitlement } from "../entitlements";
import { billingRegion } from "./region";
import { offerFor, type PlanCurrency } from "@railor/database/catalog";
import { PAID_PLANS, planName } from "../plans";
import { appOrigin } from "../security";
import { TOP_UP_AMOUNTS_CENTS } from "../wallet-options";
import { arcCheckoutId, createArcPayment, decimalToCents, getArcPayment } from "./arcpay";
import { arcpayConfig, creemConfig, dodoConfig, dodoCurrency, dodoPlanProduct, planForCreemProduct, planForDodoProduct, type CreemConfig, type DodoConfig, type PayMethod } from "./config";
import { changeCreemPlan, createCreemCheckout, creemId, getCreemCheckout, getCreemSubscription, setCreemCancelAtPeriodEnd, type CreemSubscription } from "./creem";
import { changeDodoPlan, createDodoCheckout, getDodoCheckout, getDodoPayment, getDodoRefund, getDodoSubscription, setDodoCancelAtPeriodEnd, type DodoSubscription } from "./dodo";
import { BillingProviderError } from "./provider-error";

import { BILLING_ERROR_TEXT, BillingError } from "./errors";

export { BILLING_ERROR_TEXT, BillingError, type BillingErrorCode } from "./errors";

const managers = new Set(["owner", "admin"]);
const MIN_CHECK_GAP_MS = 4_000;

function requireManager(session: SessionContext) {
  if (session.user.email === "demo@railor.dev" || !session.organization || !session.role || !managers.has(session.role)) throw new BillingError("forbidden", BILLING_ERROR_TEXT.forbidden);
  return session.organization;
}


function providerFailed(error: unknown): never {
  if (error instanceof BillingError) throw error;
  console.error("[billing]", error instanceof Error ? error.message : error);
  throw new BillingError("provider_unavailable", BILLING_ERROR_TEXT.provider_unavailable);
}

export interface CheckoutRequest {
  purpose: "plan" | "top_up";
  plan?: string | null;
  displayedCurrency?: string;
  /** Only accepted to detect obsolete forms and prevent an unintended paid checkout. */
  trial?: boolean;
  amountCents?: number | null;
  method: PayMethod;
  /** A Railor discount code the person entered, if any. */
  discountCode?: string | null;
}

/** Smallest USDC charge ArcPay is asked to collect, in cents. */
const MIN_USDC_CHARGE_CENTS = 100;

/** Opens a checkout and returns where to send the person: the provider's page, or Railor's status page for USDC. */
export async function startCheckout(session: SessionContext, request: CheckoutRequest): Promise<{ redirect: string }> {
  const organization = requireManager(session);
  if (request.trial) throw new BillingError("trial_unavailable", BILLING_ERROR_TEXT.trial_unavailable);
  const db = await getDb();
  let plan: BillingPlan | null = null;
  let amountCents: number;
  let currency: PlanCurrency = "USD";
  if (request.purpose === "plan") {
    if (!PAID_PLANS.includes(request.plan as BillingPlan)) throw new BillingError("unknown_plan", BILLING_ERROR_TEXT.unknown_plan);
    plan = request.plan as BillingPlan;
    const offer = offerFor(plan, await billingRegion());
    amountCents = offer.amount;
    currency = offer.currency;
    if (request.displayedCurrency !== undefined && request.displayedCurrency !== currency) throw new BillingError("price_changed", BILLING_ERROR_TEXT.price_changed);
    if (currency === "INR") {
      if (request.method !== "card") throw new BillingError("method_unavailable", BILLING_ERROR_TEXT.method_unavailable);
      if (request.discountCode?.trim()) throw new BillingError("discount_not_here", BILLING_ERROR_TEXT.discount_not_here);
    }
    if ((await getEntitlement(organization.id, db)).plan === "founding") throw new BillingError("founding", BILLING_ERROR_TEXT.founding);
  } else {
    amountCents = Number(request.amountCents);
    if (!(TOP_UP_AMOUNTS_CENTS as readonly number[]).includes(amountCents)) throw new BillingError("bad_amount", BILLING_ERROR_TEXT.bad_amount);
  }
  let discount: { codeId: string; code: string; chargeCents: number; onDodo: boolean; onCreem: boolean } | null = null;
  if (request.discountCode?.trim()) {
    const checked = await checkDiscountCode(db, { code: request.discountCode, organizationId: organization.id, purpose: request.purpose, plan });
    if (!checked.ok) {
      const misplaced = checked.reason === "wrong_purchase" || checked.reason === "wrong_plan";
      throw new BillingError(misplaced ? "discount_not_here" : "discount_invalid", BILLING_ERROR_TEXT[misplaced ? "discount_not_here" : "discount_invalid"]);
    }
    const { chargeCents } = priceWithDiscount(checked.code, amountCents);
    discount = {
      codeId: checked.code.id,
      code: checked.code.code,
      chargeCents,
      onDodo: Boolean(checked.code.dodoDiscountId),
      onCreem: Boolean(checked.code.creemDiscountId),
    };
  }
  const subscription = plan ? await currentBillingSubscription(db, organization.id) : null;
  const renewing = subscription?.status === "active" ? subscription : null;
  if (subscription && (!renewing || (subscription.trialEndsAt && subscription.trialEndsAt > new Date()))) {
    throw new BillingError("has_subscription", BILLING_ERROR_TEXT.has_subscription);
  }
  const origin = appOrigin();
  const metadata = (id: string) => ({ railor_checkout: id, railor_org: organization.id, railor_purpose: request.purpose, ...(plan ? { railor_plan: plan } : {}) });

  if (request.method === "card") {
    if (plan && renewing) {
      // One subscription per workspace: changing plan moves it on whichever card processor owns it.
      if (discount) throw new BillingError("discount_not_here", BILLING_ERROR_TEXT.discount_not_here);
      if (renewing.plan === plan) throw new BillingError("already_on_plan", BILLING_ERROR_TEXT.already_on_plan);
      if (renewing.currency !== currency) throw new BillingError("method_unavailable", "Cross-currency changes require a new subscription.");
      if (renewing.provider === "dodo") {
        const dodo = dodoConfig();
        const product = dodo ? dodoPlanProduct(dodo, plan, currency) : null;
        if (!dodo || !product) throw new BillingError("method_unavailable", BILLING_ERROR_TEXT.method_unavailable);
        try {
          await changeDodoPlan(dodo, renewing.providerSubscriptionId, product);
          await reconcileDodoSubscription(renewing.providerSubscriptionId);
        } catch (error) { providerFailed(error); }
        return { redirect: "/app/upgrade?billing=changed" };
      }
      const creem = creemConfig();
      const product = creem?.products[plan] ?? null;
      if (!creem || !product) throw new BillingError("method_unavailable", BILLING_ERROR_TEXT.method_unavailable);
      try {
        await changeCreemPlan(creem, renewing.providerSubscriptionId, product);
        await reconcileCreemSubscription(renewing.providerSubscriptionId);
      } catch (error) { providerFailed(error); }
      return { redirect: "/app/upgrade?billing=changed" };
    }

    const dodo = dodoConfig();
    const dodoProduct = dodo ? (plan ? dodoPlanProduct(dodo, plan, currency) : dodo.products.topUp) : null;
    if (currency === "INR" && !dodoProduct) throw new BillingError("method_unavailable", BILLING_ERROR_TEXT.method_unavailable);
    if (dodo && dodoProduct) {
      if (discount && !discount.onDodo) throw new BillingError("discount_card_unavailable", BILLING_ERROR_TEXT.discount_card_unavailable);
      const checkout = await createBillingCheckout(db, { organizationId: organization.id, userId: session.user.id, provider: "dodo", purpose: request.purpose, plan, amountCents, currency, testMode: dodo.testMode, discount: discount ? { codeId: discount.codeId, chargeCents: discount.chargeCents } : null });
      try {
        const created = await createDodoCheckout(dodo, {
          productId: dodoProduct,
          planCurrency: plan ? currency : undefined,
          amountCents: plan ? undefined : amountCents,
          customer: { email: session.user.email, name: session.user.name },
          returnUrl: `${origin}/app/billing/return?checkout=${checkout.id}`,
          cancelUrl: `${origin}${plan ? "/app/upgrade" : "/app/wallet"}`,
          metadata: metadata(checkout.id),
          discountCode: discount?.code ?? null,
        });
        await attachCheckoutSession(db, checkout.id, { providerSessionId: created.sessionId, checkoutUrl: created.checkoutUrl });
        return { redirect: created.checkoutUrl };
      } catch (error) { providerFailed(error); }
    }

    const config = creemConfig();
    const product = config ? (plan ? config.products[plan] : config.products.topUp) : null;
    if (!config || !product) throw new BillingError("method_unavailable", BILLING_ERROR_TEXT.method_unavailable);
    if (discount && !discount.onCreem) throw new BillingError("discount_card_unavailable", BILLING_ERROR_TEXT.discount_card_unavailable);
    const checkout = await createBillingCheckout(db, { organizationId: organization.id, userId: session.user.id, provider: "creem", purpose: request.purpose, plan, amountCents, testMode: config.testMode, discount: discount ? { codeId: discount.codeId, chargeCents: discount.chargeCents } : null });
    try {
      const created = await createCreemCheckout(config, {
        productId: product,
        amountCents: plan ? undefined : amountCents,
        requestId: checkout.id,
        customerEmail: session.user.email,
        successUrl: `${origin}/app/billing/return?checkout=${checkout.id}`,
        metadata: metadata(checkout.id),
        discountCode: discount?.code ?? null,
      });
      await attachCheckoutSession(db, checkout.id, { providerSessionId: created.sessionId, checkoutUrl: created.checkoutUrl });
      return { redirect: created.checkoutUrl };
    } catch (error) { providerFailed(error); }
  }

  const config = arcpayConfig();
  if (!config) throw new BillingError("method_unavailable", BILLING_ERROR_TEXT.method_unavailable);
  if (renewing) throw new BillingError("has_subscription", BILLING_ERROR_TEXT.has_subscription);
  if (discount && discount.chargeCents < MIN_USDC_CHARGE_CENTS) throw new BillingError("discount_too_large", BILLING_ERROR_TEXT.discount_too_large);
  const checkout = await createBillingCheckout(db, { organizationId: organization.id, userId: session.user.id, provider: "arcpay", purpose: request.purpose, plan, amountCents, testMode: config.testMode, discount: discount ? { codeId: discount.codeId, chargeCents: discount.chargeCents } : null });
  try {
    const created = await createArcPayment(config, {
      // What the person pays: the price, less any discount. The checkout still records the full value bought.
      amountCents: discount?.chargeCents ?? amountCents,
      description: plan ? `Railor ${planName(plan)} plan, one month` : "Railor wallet top-up",
      customerEmail: session.user.email,
      metadata: metadata(checkout.id),
      idempotencyKey: checkout.id,
    });
    await attachCheckoutSession(db, checkout.id, { providerSessionId: created.id, checkoutUrl: created.checkoutUrl });
  } catch (error) { providerFailed(error); }
  // ArcPay has no return address, so Railor's status page opens its checkout and watches for the payment.
  return { redirect: `/app/billing/return?checkout=${checkout.id}` };
}

/** Creem's status words, in the ones Railor's records use: only "active" turns plan time on. */
function snapshotFrom(subscription: CreemSubscription, plan: BillingPlan, testMode: boolean): Omit<SubscriptionSnapshot, "organizationId"> {
  const end = subscription.current_period_end_date ? new Date(subscription.current_period_end_date) : null;
  // A scheduled cancellation is still paid and running; it just won't renew.
  const stopping = subscription.status === "scheduled_cancel";
  return {
    provider: "creem",
    providerSubscriptionId: subscription.id,
    providerCustomerId: creemId(subscription.customer),
    plan,
    status: stopping || subscription.status === "trialing" ? "active" : subscription.status,
    currentPeriodEnd: end && !Number.isNaN(end.getTime()) ? end : null,
    cancelAtPeriodEnd: stopping,
    testMode,
  };
}

function dodoSnapshotFrom(subscription: DodoSubscription, plan: BillingPlan, testMode: boolean, currency: PlanCurrency): Omit<SubscriptionSnapshot, "organizationId"> {
  const end = subscription.next_billing_date ? new Date(subscription.next_billing_date) : null;
  return {
    provider: "dodo", currency,
    providerSubscriptionId: subscription.subscription_id,
    providerCustomerId: subscription.customer?.customer_id ?? null,
    plan,
    status: subscription.status,
    currentPeriodEnd: end && !Number.isNaN(end.getTime()) ? end : null,
    cancelAtPeriodEnd: subscription.cancel_at_next_billing_date === true,
    testMode,
  };
}

const topUpLabel = (checkout: BillingCheckout) => `Top-up · ${checkout.provider === "arcpay" ? "USDC" : "card"}${checkout.testMode ? " (test)" : ""}`;

/** Reconcile a previously issued trial checkout so existing customers can
 * manage or cancel their subscription. New checkout requests are paid only. */
async function confirmTrial(config: DodoConfig, checkout: BillingCheckout, sub: DodoSubscription, now: Date) {
  const db = await getDb();
  const until = Date.parse(sub.next_billing_date);
  if (!checkout.trial || !checkout.plan || sub.status !== "active" ||
    sub.metadata?.railor_checkout !== checkout.id || sub.metadata?.railor_org !== checkout.organizationId ||
    sub.product_id !== dodoPlanProduct(config, checkout.plan, checkout.currency) ||
    sub.trial_period_days !== 1 || sub.trial_amount || !sub.has_payment_method ||
    (sub.collection_method && sub.collection_method !== "auto_charge") || sub.currency !== checkout.currency ||
    sub.recurring_pre_tax_amount !== checkout.amountCents || !Number.isFinite(until) ||
    until > now.getTime() + 86_400_000 + 60_000) {
    await noteCheckoutChecked(db, checkout.id, { now });
    return;
  }
  await settleAndNotify(db, {
    checkoutId: checkout.id, providerPaymentId: `trial:${sub.subscription_id}`, now,
    effect: { kind: "subscription", subscription: {
      ...dodoSnapshotFrom(sub, checkout.plan, config.testMode, checkout.currency),
      trialEndsAt: new Date(until),
    } },
  });
}

async function refreshDodo(config: DodoConfig, checkout: BillingCheckout, now: Date): Promise<void> {
  const db = await getDb();
  const sessionId = checkout.providerSessionId!;
  const status = await getDodoCheckout(config, sessionId);
  if (checkout.trial && status.subscription_id) {
    return confirmTrial(config, checkout, await getDodoSubscription(config, status.subscription_id), now);
  }
  if (!status.payment_id) {
    if (status.payment_status === "failed" || status.payment_status === "cancelled") {
      await noteCheckoutChecked(db, checkout.id, { failed: "The payment didn’t go through.", now });
      return;
    }
    await noteCheckoutChecked(db, checkout.id, { now });
    return;
  }
  const payment = await getDodoPayment(config, status.payment_id);
  const tagged = typeof payment.metadata?.railor_checkout === "string" ? payment.metadata.railor_checkout : null;
  const belongs = tagged === checkout.id || (!tagged && payment.checkout_session_id === sessionId);
  if (!belongs) {
    console.error("[billing] Dodo payment does not belong to this checkout");
    await noteCheckoutChecked(db, checkout.id, { now });
    return;
  }
  const paymentStatus = payment.status ?? status.payment_status;
  if (paymentStatus === "failed" || paymentStatus === "cancelled") {
    await noteCheckoutChecked(db, checkout.id, { failed: payment.error_message?.slice(0, 200) || "The payment didn’t go through.", now });
    return;
  }
  if (paymentStatus !== "succeeded") { await noteCheckoutChecked(db, checkout.id, { now }); return; }
  if (checkout.purpose === "top_up") {
    const cartMatches = !payment.product_cart?.length || payment.product_cart.some((item) => item.product_id === config.products.topUp);
    const expected = checkout.chargeCents ?? checkout.amountCents;
    // In USD, total_amount includes any MoR tax on top, so it must be at least what Railor priced.
    const usdAmount = String(payment.currency).toUpperCase() === "USD" ? payment.total_amount : null;
    // Paid in another currency, only the settled dollars can be compared. Fees and tax come out of them, so
    // half is the floor: enough to catch a product that ignored the amount and charged its own minimum.
    const settledUsd = usdAmount === null && String(payment.settlement_currency).toUpperCase() === "USD" ? payment.settlement_amount ?? null : null;
    if (!cartMatches || (usdAmount !== null && usdAmount < expected) || (settledUsd !== null && settledUsd < expected / 2)) {
      console.error("[billing] Dodo payment differs from what Railor priced");
      await noteCheckoutChecked(db, checkout.id, { failed: "The payment didn’t match the amount due. Contact us and we’ll sort it out.", now });
      return;
    }
    await settleBillingCheckout(db, { checkoutId: checkout.id, providerPaymentId: payment.payment_id, effect: { kind: "top_up", label: topUpLabel(checkout) }, now });
    return;
  }
  const subscriptionId = payment.subscription_id ?? payment.subscription_ids?.[0] ?? status.subscription_id ?? null;
  if (!subscriptionId) { await noteCheckoutChecked(db, checkout.id, { now }); return; }
  const subscription = await getDodoSubscription(config, subscriptionId);
  if (checkout.trial) return confirmTrial(config, checkout, subscription, now);
  const plan = planForDodoProduct(config, subscription.product_id);
  if (!plan || plan !== checkout.plan || dodoCurrency(config, subscription.product_id) !== checkout.currency ||
    payment.currency !== checkout.currency ||
    !Number.isSafeInteger(payment.total_amount) || payment.total_amount < (checkout.chargeCents ?? checkout.amountCents)) {
    console.error("[billing] Dodo subscription differs from the checkout");
    await noteCheckoutChecked(db, checkout.id, { failed: "The payment didn’t match the plan chosen. Contact us and we’ll sort it out.", now });
    return;
  }
  await settleAndNotify(db, { checkoutId: checkout.id, providerPaymentId: payment.payment_id, effect: { kind: "subscription", subscription: dodoSnapshotFrom(subscription, plan, config.testMode, checkout.currency) }, now });
}

async function refreshCreem(config: CreemConfig, checkout: BillingCheckout, now: Date): Promise<void> {
  const db = await getDb();
  const sessionId = checkout.providerSessionId!;
  const remote = await getCreemCheckout(config, sessionId);
  const tagged = remote.request_id ?? (typeof remote.metadata?.railor_checkout === "string" ? remote.metadata.railor_checkout : null);
  if (remote.id !== sessionId || (tagged && tagged !== checkout.id)) {
    console.error("[billing] Creem checkout does not match Railor's", { checkout: checkout.id });
    await noteCheckoutChecked(db, checkout.id, { now });
    return;
  }
  if (remote.status === "expired") {
    await noteCheckoutChecked(db, checkout.id, { failed: "The checkout expired before it was paid.", now });
    return;
  }
  const order = remote.order;
  if (remote.status !== "completed" || (order?.status && order.status !== "paid")) { await noteCheckoutChecked(db, checkout.id, { now }); return; }
  const paymentId = order?.transaction ?? order?.id ?? remote.id;
  if (checkout.purpose === "top_up") {
    // Credit only what was priced here: the right product, in dollars, at the amount Railor set (tax comes on top).
    const priced = order?.sub_total ?? order?.amount;
    if (creemId(remote.product) !== config.products.topUp || String(order?.currency).toUpperCase() !== "USD" || priced !== checkout.amountCents) {
      console.error("[billing] Creem payment differs from what Railor priced", { checkout: checkout.id, priced, currency: order?.currency });
      await noteCheckoutChecked(db, checkout.id, { failed: "The payment didn’t match the amount due. Contact us and we’ll sort it out.", now });
      return;
    }
    await settleBillingCheckout(db, { checkoutId: checkout.id, providerPaymentId: paymentId, effect: { kind: "top_up", label: topUpLabel(checkout) }, now });
    return;
  }
  const subscriptionId = creemId(remote.subscription);
  if (!subscriptionId) { await noteCheckoutChecked(db, checkout.id, { now }); return; }
  const subscription = await getCreemSubscription(config, subscriptionId);
  const plan = planForCreemProduct(config, creemId(subscription.product));
  if (plan !== checkout.plan) {
    console.error("[billing] Creem subscription is for a different plan than the checkout", { checkout: checkout.id });
    await noteCheckoutChecked(db, checkout.id, { failed: "The payment didn’t match the plan chosen. Contact us and we’ll sort it out.", now });
    return;
  }
  await settleAndNotify(db, { checkoutId: checkout.id, providerPaymentId: paymentId, effect: { kind: "subscription", subscription: snapshotFrom(subscription, plan!, config.testMode) }, now }, subscription.status === "trialing");
}

async function refreshArc(checkout: BillingCheckout, now: Date): Promise<void> {
  const config = arcpayConfig();
  if (!config) return;
  const db = await getDb();
  const payment = await getArcPayment(config, checkout.providerSessionId!);
  const tagged = arcCheckoutId(payment);
  if (payment.id !== checkout.providerSessionId || (tagged && tagged !== checkout.id)) {
    console.error("[billing] ArcPay payment does not match its checkout", { checkout: checkout.id });
    await noteCheckoutChecked(db, checkout.id, { now });
    return;
  }
  if (payment.status === "failed" || payment.status === "expired" || payment.status === "refunded") {
    await noteCheckoutChecked(db, checkout.id, { failed: payment.status === "expired" ? "The USDC checkout expired before it was paid." : "The USDC payment didn’t go through.", now });
    return;
  }
  if (payment.status !== "confirmed") { await noteCheckoutChecked(db, checkout.id, { now }); return; }
  const cents = decimalToCents(payment.amount);
  const modeMatches = payment.isTest === undefined || payment.isTest === checkout.testMode;
  if (cents !== (checkout.chargeCents ?? checkout.amountCents) || String(payment.currency).toUpperCase() !== "USDC" || !modeMatches) {
    console.error("[billing] ArcPay payment differs from what Railor priced", { checkout: checkout.id, cents, currency: payment.currency });
    await noteCheckoutChecked(db, checkout.id, { failed: "The USDC payment didn’t match the amount due. Contact us and we’ll sort it out.", now });
    return;
  }
  await settleAndNotify(db, {
    checkoutId: checkout.id,
    providerPaymentId: payment.id,
    effect: checkout.purpose === "top_up" ? { kind: "top_up", label: topUpLabel(checkout) } : { kind: "plan_month" },
    now,
  });
}

/**
 * Asks the provider about a checkout that isn't paid yet and applies what it
 * says. Polls are throttled per checkout; webhooks pass `force`.
 */
export async function refreshCheckout(checkout: BillingCheckout, options: { force?: boolean; now?: Date } = {}): Promise<BillingCheckout> {
  const now = options.now ?? new Date();
  if (checkout.status === "paid" || !checkout.providerSessionId) return checkout;
  if (!options.force && checkout.lastCheckedAt && now.getTime() - checkout.lastCheckedAt.getTime() < MIN_CHECK_GAP_MS) return checkout;
  try {
    if (checkout.provider === "dodo") {
      const config = dodoConfig();
      if (config) await refreshDodo(config, checkout, now);
    } else if (checkout.provider === "creem") {
      const config = creemConfig();
      if (config) await refreshCreem(config, checkout, now);
    } else if (checkout.provider === "arcpay") {
      await refreshArc(checkout, now);
    }
  } catch (error) {
    // Polls can wait for the next refresh. A forced Dodo read must reach the
    // webhook handler so it can request redelivery on a provider failure.
    if (!(error instanceof BillingProviderError) || (options.force && checkout.provider === "dodo")) throw error;
    console.error("[billing]", error.message);
  }
  return (await getBillingCheckout(await getDb(), checkout.id)) ?? checkout;
}

/** Reads a card subscription from Dodo Payments and keeps the workspace's plan in step with it. */
export async function reconcileDodoSubscription(subscriptionId: string): Promise<void> {
  const config = dodoConfig();
  if (!config) return;
  const db = await getDb();
  const subscription = await getDodoSubscription(config, subscriptionId);
  const plan = planForDodoProduct(config, subscription.product_id);
  if (!plan) { console.error("[billing] Dodo subscription for an unknown product"); return; }
  const existing = await findBillingSubscription(db, subscriptionId, "dodo");
  const organizationId = existing?.organizationId;
  if (!organizationId) {
    const checkoutId = typeof subscription.metadata?.railor_checkout === "string" ? subscription.metadata.railor_checkout : null;
    const checkout = checkoutId ? await getBillingCheckout(db, checkoutId) : null;
    if (!checkout || checkout.provider !== "dodo" || checkout.purpose !== "plan" || subscription.metadata?.railor_org !== checkout.organizationId) return;
    if (checkout.trial) return confirmTrial(config, checkout, subscription, new Date());
    if (checkout.status !== "paid") await refreshDodoEventCheckout(checkout, subscription.status === "active");
    // Only a verified and settled checkout can establish subscription ownership.
    return;
  }
  await syncBillingSubscription(db, { organizationId, trialEndsAt: existing?.trialEndsAt, ...dodoSnapshotFrom(subscription, plan, config.testMode, dodoCurrency(config, subscription.product_id)!) });
}

/** Reads a card subscription from Creem and keeps the workspace's plan in step with it. */
export async function reconcileCreemSubscription(subscriptionId: string): Promise<void> {
  const config = creemConfig();
  if (!config) return;
  const db = await getDb();
  const subscription = await getCreemSubscription(config, subscriptionId);
  const plan = planForCreemProduct(config, creemId(subscription.product));
  if (!plan) { console.error("[billing] Creem subscription for a product Railor doesn't sell", { product: creemId(subscription.product) }); return; }
  const organizationId = (await findBillingSubscription(db, subscriptionId, "creem"))?.organizationId ?? null;
  if (!organizationId) {
    const checkoutId = typeof subscription.metadata?.railor_checkout === "string" ? subscription.metadata.railor_checkout : null;
    const checkout = checkoutId ? await getBillingCheckout(db, checkoutId) : null;
    if (!checkout || checkout.provider !== "creem" || checkout.purpose !== "plan" || subscription.metadata?.railor_org !== checkout.organizationId) return;
    if (checkout.status !== "paid") await refreshCheckout(checkout, { force: true });
    // Only a verified and settled checkout can establish subscription ownership.
    return;
  }
  await syncBillingSubscription(db, { organizationId, ...snapshotFrom(subscription, plan, config.testMode) });
}

const record = (value: unknown): Record<string, unknown> => (value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {});
const text = (value: unknown) => (typeof value === "string" && value.length <= 200 ? value : null);

// Dodo can notify us before the checkout API exposes the payment. Ask for
// another delivery until the provider confirms a final state, even if the
// buyer has closed the checkout tab. Never grant access from the event alone.
async function refreshDodoEventCheckout(checkout: BillingCheckout, expectsPayment: boolean) {
  const latest = await refreshCheckout(checkout, { force: true });
  if (expectsPayment && latest.status === "pending") {
    throw new BillingProviderError("Dodo payment confirmation still pending");
  }
}

/** A verified Dodo Payments webhook: find what it is about, then read it back from Dodo. */
export async function handleDodoEvent(event: unknown): Promise<void> {
  const body = record(event);
  const type = text(body.type) ?? "";
  const data = record(body.data);
  const db = await getDb();
  const subscriptionId = text(data.subscription_id);
  if (type.startsWith("payment.")) {
    const checkoutId = text(record(data.metadata).railor_checkout);
    const sessionId = text(data.checkout_session_id);
    const byId = checkoutId && /^[0-9a-f-]{36}$/i.test(checkoutId) ? await getBillingCheckout(db, checkoutId) : null;
    const checkout = byId ?? (sessionId ? await findCheckoutBySession(db, "dodo", sessionId) : null);
    if (checkout?.provider === "dodo") await refreshDodoEventCheckout(checkout, type === "payment.succeeded");
  }
  // Renewals, plan changes and cancellations all arrive with the subscription's id.
  if (subscriptionId && (type.startsWith("subscription.") || type === "payment.succeeded")) {
    await reconcileDodoSubscription(subscriptionId);
  }
  if (type === "refund.succeeded") {
    const config = dodoConfig();
    const refundId = text(data.refund_id);
    if (config && refundId) await applyDodoRefund(config, refundId);
  }
  // Disputes are not undone automatically: an operator decides what to revoke.
  if (type.startsWith("dispute.")) {
    console.error("[billing] Dodo dispute needs an operator");
  }
}

/** A refund Dodo confirms takes the same share of a top-up's credit back. Plan refunds are left to an operator. */
async function applyDodoRefund(config: DodoConfig, refundId: string): Promise<void> {
  const refund = await getDodoRefund(config, refundId);
  if (refund.status !== "succeeded") return;
  const db = await getDb();
  const checkout = await findCheckoutByPayment(db, "dodo", refund.payment_id);
  const operator = () => console.error("[billing] Dodo refund needs an operator");
  if (checkout?.purpose !== "top_up") return operator();
  let amountCents = checkout.amountCents;
  if (refund.is_partial) {
    // The refund is in the currency paid, tax included, so take the same share of the credit.
    const payment = await getDodoPayment(config, refund.payment_id);
    const sameCurrency = !refund.currency || refund.currency.toUpperCase() === String(payment.currency).toUpperCase();
    if (!refund.amount || !payment.total_amount || !sameCurrency) return operator();
    amountCents = Math.round((checkout.amountCents * refund.amount) / payment.total_amount);
  }
  await takeBackTopUp(db, { checkout, refundId: refund.refund_id, amountCents });
}

/** A verified Creem webhook: find what it is about, then read it back from Creem. */
export async function handleCreemEvent(event: unknown): Promise<void> {
  const body = record(event);
  const type = text(body.eventType) ?? "";
  const data = record(body.object);
  if (type === "checkout.completed") {
    const db = await getDb();
    const checkoutId = text(data.request_id) ?? text(record(data.metadata).railor_checkout);
    const sessionId = text(data.id);
    const byId = checkoutId && /^[0-9a-f-]{36}$/i.test(checkoutId) ? await getBillingCheckout(db, checkoutId) : null;
    const checkout = byId ?? (sessionId ? await findCheckoutBySession(db, "creem", sessionId) : null);
    if (checkout) await refreshCheckout(checkout, { force: true });
    return;
  }
  // Renewals, plan changes and cancellations all arrive as the subscription itself.
  const subscriptionId = text(data.id);
  if (type.startsWith("subscription.") && subscriptionId) { await reconcileCreemSubscription(subscriptionId); return; }
  // Money going back is not undone automatically: an operator decides what to take away.
  if (type === "refund.created" || type === "dispute.created") console.error("[billing] Creem needs an operator", { type, event: text(body.id) });
}

/** A verified ArcPay webhook: look the payment up and apply it. */
export async function handleArcEvent(event: unknown): Promise<void> {
  const data = record(record(event).data);
  const paymentId = text(data.id) ?? text(data.paymentId);
  if (!paymentId) return;
  const checkout = await findCheckoutBySession(await getDb(), "arcpay", paymentId);
  if (checkout) await refreshCheckout(checkout, { force: true });
}

/** Stops or restarts the card plan's renewal at the end of the paid period. */
export async function setRenewal(session: SessionContext, cancel: boolean): Promise<void> {
  const organization = requireManager(session);
  const subscription = await currentBillingSubscription(await getDb(), organization.id);
  if (!subscription) throw new BillingError("no_subscription", BILLING_ERROR_TEXT.no_subscription);
  if (subscription.provider === "dodo") {
    const config = dodoConfig();
    if (!config) throw new BillingError("no_subscription", BILLING_ERROR_TEXT.no_subscription);
    try {
      await setDodoCancelAtPeriodEnd(config, subscription.providerSubscriptionId, cancel);
      await reconcileDodoSubscription(subscription.providerSubscriptionId);
    } catch (error) { providerFailed(error); }
    return;
  }
  const config = creemConfig();
  if (!config) throw new BillingError("no_subscription", BILLING_ERROR_TEXT.no_subscription);
  try {
    await setCreemCancelAtPeriodEnd(config, subscription.providerSubscriptionId, cancel);
    await reconcileCreemSubscription(subscription.providerSubscriptionId);
  } catch (error) { providerFailed(error); }
}
