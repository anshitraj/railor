/**
 * Which ways to pay are switched on, read from the environment.
 *
 *   Card (Creem, merchant of record):
 *     CREEM_API_KEY (creem_test_… or a live key), CREEM_WEBHOOK_SECRET,
 *     CREEM_PRODUCT_PLUS / _PRO / _BUSINESS / _SCALE — monthly subscription products,
 *     CREEM_PRODUCT_TOP_UP                   — one-time product; Railor sets the price.
 *   Crypto (USDC through ArcPay): shown as "coming soon" until
 *     CRYPTO_PAYMENTS=enabled, then ARCPAY_API_KEY, ARCPAY_WEBHOOK_SECRET,
 *     ARCPAY_BASE_URL (default https://arcpay.systems).
 *
 * A production deployment never offers a test-mode provider unless
 * BILLING_ALLOW_TEST_MODE=enabled, so test keys can't hand out real plans.
 */
import type { BillingPlan } from "@railor/database";
import { isProductionDeployment } from "../deploy-env";
import { PAID_PLANS } from "../plans";

export type PayMethod = "card" | "usdc";
export const PAY_METHODS: readonly PayMethod[] = ["card", "usdc"];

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
      pro: productId("CREEM_PRODUCT_PRO"),
      business: productId("CREEM_PRODUCT_BUSINESS"),
      scale: productId("CREEM_PRODUCT_SCALE"),
      topUp: productId("CREEM_PRODUCT_TOP_UP"),
    },
  };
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

/** The plan a Creem product sells, or null for a product Railor doesn't know. */
export function planForCreemProduct(config: CreemConfig, product: string | null | undefined): BillingPlan | null {
  if (!product) return null;
  for (const plan of PAID_PLANS) if (config.products[plan] === product) return plan;
  return null;
}

export interface MethodAvailability { card: boolean; usdc: boolean; cardTest: boolean; usdcTest: boolean }

/** Which methods can pay for this thing right now. */
export function availableMethods(purpose: "plan" | "top_up", plan?: BillingPlan): MethodAvailability {
  let creem: CreemConfig | null = null;
  let arc: ArcPayConfig | null = null;
  try { creem = creemConfig(); } catch { creem = null; }
  try { arc = arcpayConfig(); } catch { arc = null; }
  const product = creem ? (purpose === "plan" ? (plan ? creem.products[plan] : null) : creem.products.topUp) : null;
  return { card: Boolean(product), usdc: Boolean(arc), cardTest: Boolean(product && creem?.testMode), usdcTest: Boolean(arc?.testMode) };
}
