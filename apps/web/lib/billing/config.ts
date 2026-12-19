/**
 * Which ways to pay are switched on, read from the environment.
 *
 *   Card and UPI (Dodo Payments, merchant of record — primary when configured):
 *     DODO_PAYMENTS_API_KEY, DODO_PAYMENTS_WEBHOOK_KEY,
 *     DODO_PAYMENTS_ENVIRONMENT = test_mode | live_mode (default test_mode unless dodo_live_…),
 *     DODO_PRODUCT_PLUS / _FREELANCER / _PLUS_IN / _FREELANCER_IN / _BUSINESS — monthly subscription products,
 *     DODO_PRODUCT_TOP_UP                           — one-time, pay-what-you-want product.
 *   Card fallback / legacy subscriptions (Creem, merchant of record):
 *     CREEM_API_KEY (creem_test_… or a live key), CREEM_WEBHOOK_SECRET,
 *     CREEM_PRODUCT_PLUS / _PRO / _BUSINESS / _SCALE — monthly subscription products,
 *     CREEM_PRODUCT_TOP_UP                           — one-time product; Railor sets the price.
 *   Crypto (USDC through ArcPay): shown as "coming soon" until
 *     CRYPTO_PAYMENTS=enabled, then ARCPAY_API_KEY, ARCPAY_WEBHOOK_SECRET,
 *     ARCPAY_BASE_URL (default https://arcpay.systems).
 *
 * A production deployment never offers a test-mode provider unless
 * BILLING_ALLOW_TEST_MODE=enabled, so test keys can't hand out real plans.
 */
import type { BillingPlan } from "@railor/database";
import { isProductionDeployment } from "../deploy-env";

export type PayMethod = "card" | "usdc";
export const PAY_METHODS: readonly PayMethod[] = ["card", "usdc"];
export type CardBillingProvider = "dodo" | "creem";

const ALL_BILLING_PLANS: readonly BillingPlan[] = ["plus", "freelancer", "pro", "business", "scale"];

export interface DodoConfig {
  india?: Partial<Record<BillingPlan, string | null>>;
  apiKey: string;
  webhookKey: string | null;
  baseUrl: string;
  testMode: boolean;
  products: Record<BillingPlan | "topUp", string | null>;
}

export interface CreemConfig {
  apiKey: string;
  webhookSecret: string | null;
  baseUrl: string;
  testMode: boolean;
  products: Record<BillingPlan | "topUp", string | null>;
}

export interface ArcPayConfig {
  apiKey: string;
  webhookSecret: string | null;
  baseUrl: string;
  testMode: boolean;
}

const read = (name: string) => process.env[name]?.trim() || null;
const productId = (name: string) => { const value = read(name); return value && /^[A-Za-z0-9_-]{3,80}$/.test(value) ? value : null; };

export function testModeAllowed(): boolean {
  return !isProductionDeployment() || read("BILLING_ALLOW_TEST_MODE")?.toLowerCase() === "enabled";
}

export function dodoConfig(): DodoConfig | null {
  const apiKey = read("DODO_PAYMENTS_API_KEY");
  if (!apiKey) return null;
  const env = read("DODO_PAYMENTS_ENVIRONMENT")?.toLowerCase();
  const testMode = env === "live_mode" ? false : env === "test_mode" ? true : !apiKey.startsWith("dodo_live_");
  if (testMode && !testModeAllowed()) return null;
  return {
    apiKey,
    india: { plus: productId("DODO_PRODUCT_PLUS_IN"), freelancer: productId("DODO_PRODUCT_FREELANCER_IN") },
    webhookKey: read("DODO_PAYMENTS_WEBHOOK_KEY") ?? read("DODO_PAYMENTS_WEBHOOK_SECRET"),
    baseUrl: testMode ? "https://test.dodopayments.com" : "https://live.dodopayments.com",
    testMode,
    products: {
      plus: productId("DODO_PRODUCT_PLUS"),
      freelancer: productId("DODO_PRODUCT_FREELANCER"),
      pro: productId("DODO_PRODUCT_PRO"),
      business: productId("DODO_PRODUCT_BUSINESS"),
      scale: productId("DODO_PRODUCT_SCALE"),
      topUp: productId("DODO_PRODUCT_TOP_UP"),
    },
  };
}

export function creemConfig(): CreemConfig | null {
  const apiKey = read("CREEM_API_KEY");
  if (!apiKey) return null;
  const testMode = apiKey.startsWith("creem_test_");
  if (testMode && !testModeAllowed()) return null;
  return {
    apiKey,
    webhookSecret: read("CREEM_WEBHOOK_SECRET"),
    baseUrl: testMode ? "https://test-api.creem.io" : "https://api.creem.io",
    testMode,
    products: {
      plus: productId("CREEM_PRODUCT_PLUS"),
      freelancer: productId("CREEM_PRODUCT_FREELANCER"),
      pro: productId("CREEM_PRODUCT_PRO"),
      business: productId("CREEM_PRODUCT_BUSINESS"),
      scale: productId("CREEM_PRODUCT_SCALE"),
      topUp: productId("CREEM_PRODUCT_TOP_UP"),
    },
  };
}

/** Which card processor handles new checkouts: Dodo Payments when configured, else Creem. */
export function activeCardProvider(): CardBillingProvider | null {
  if (dodoConfig()) return "dodo";
  if (creemConfig()) return "creem";
  return null;
}

/** Crypto is built but not open: the buttons say "coming soon" until this is switched on. */
export const cryptoPaymentsEnabled = () => read("CRYPTO_PAYMENTS")?.toLowerCase() === "enabled";

export function arcpayConfig(): ArcPayConfig | null {
  if (!cryptoPaymentsEnabled()) return null;
  const apiKey = read("ARCPAY_API_KEY");
  if (!apiKey) return null;
  const testMode = !apiKey.startsWith("sk_arc_live_");
  if (testMode && !testModeAllowed()) return null;
  let baseUrl = "https://arcpay.systems";
  const custom = read("ARCPAY_BASE_URL");
  if (custom) {
    const url = new URL(custom);
    if (url.protocol !== "https:" && !(process.env.NODE_ENV !== "production" && url.hostname === "localhost")) throw new Error("ARCPAY_BASE_URL must be HTTPS");
    baseUrl = url.origin;
  }
  return { apiKey, webhookSecret: read("ARCPAY_WEBHOOK_SECRET"), baseUrl, testMode };
}

/** The plan a Dodo product sells, or null for a product Railor doesn't know. */
export function planForDodoProduct(config: DodoConfig, product: string | null | undefined): BillingPlan | null {
  if (!product) return null;
  const matches = ALL_BILLING_PLANS.filter(plan => config.products[plan] === product || config.india?.[plan] === product);
  return matches.length === 1 && dodoCurrency(config, product) ? matches[0]! : null;
}

export function dodoCurrency(config: DodoConfig, product: string) {
  const india = Object.values(config.india ?? {}).includes(product);
  const global = Object.values(config.products).includes(product);
  return india === global ? null : india ? "INR" : "USD";
}

export function dodoPlanProduct(config: DodoConfig, plan: BillingPlan, currency: "USD" | "INR") {
  const product = currency === "INR" ? config.india?.[plan] : config.products[plan];
  return product && planForDodoProduct(config, product) === plan ? product : null;
}

/** The plan a Creem product sells, or null for a product Railor doesn't know. */
export function planForCreemProduct(config: CreemConfig, product: string | null | undefined): BillingPlan | null {
  if (!product) return null;
  for (const plan of ALL_BILLING_PLANS) if (config.products[plan] === product) return plan;
  return null;
}

export interface MethodAvailability {
  card: boolean;
  usdc: boolean;
  cardTest: boolean;
  usdcTest: boolean;
  cardProvider: CardBillingProvider | null;
}

/** Which methods can pay for this thing right now. */
export function availableMethods(purpose: "plan" | "top_up", plan?: BillingPlan, currency: "USD" | "INR" = "USD"): MethodAvailability {
  let dodo: DodoConfig | null = null;
  let creem: CreemConfig | null = null;
  let arc: ArcPayConfig | null = null;
  try { dodo = dodoConfig(); } catch { dodo = null; }
  try { creem = creemConfig(); } catch { creem = null; }
  try { arc = arcpayConfig(); } catch { arc = null; }
  if (currency === "INR" && purpose === "plan") { creem = null; arc = null; }
  const dodoProduct = dodo ? (purpose === "plan" ? (plan ? dodoPlanProduct(dodo, plan, currency) : null) : dodo.products.topUp) : null;
  const creemProduct = creem ? (purpose === "plan" ? (plan ? creem.products[plan] : null) : creem.products.topUp) : null;
  if (dodo && dodoProduct) {
    return { card: true, usdc: Boolean(arc), cardTest: dodo.testMode, usdcTest: Boolean(arc?.testMode), cardProvider: "dodo" };
  }
  if (creem && creemProduct) {
    return { card: true, usdc: Boolean(arc), cardTest: creem.testMode, usdcTest: Boolean(arc?.testMode), cardProvider: "creem" };
  }
  return { card: false, usdc: Boolean(arc), cardTest: false, usdcTest: Boolean(arc?.testMode), cardProvider: null };
}
