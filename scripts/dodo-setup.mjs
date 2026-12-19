#!/usr/bin/env node
/**
 * Creates what Railor sells in a Dodo Payments account: the two paid plans, the wallet top-up and the
 * webhook. Safe to run again: what already exists is found by name and reused.
 *
 *   node scripts/dodo-setup.mjs --env-file E:\Railor\.env             create, then write the settings to a file
 *   node scripts/dodo-setup.mjs --env-file E:\Railor\.env --publish   also give them to the live Cloud Run service
 *
 * The API key is read from DODO_PAYMENTS_API_KEY (environment or the env file). Neither it nor the
 * webhook signing secret is ever printed.
 */
import { writeFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { publish, readEnvFile } from "./cloud-run.mjs";

export { readEnvFile };

const WEBHOOK_URL = "https://www.railor.xyz/api/webhooks/dodo";

const monthly = (cents, currency = "USD") => ({
  type: "recurring_price",
  price: cents,
  currency,
  discount: 0,
  purchasing_power_parity: false,
  payment_frequency_count: 1,
  payment_frequency_interval: "Month",
  // The subscription's total life. Dodo's advice for "renews until cancelled".
  subscription_period_count: 20,
  subscription_period_interval: "Year",
});

/** Plan prices match apps/web/lib/plans.ts; the top-up minimum matches the smallest choice in lib/wallet-options.ts. */
export const PRODUCTS = [
  { env: "DODO_PRODUCT_PLUS", name: "Railor Personal", description: "Railor Personal plan, billed monthly.", price: monthly(299) },
  { env: "DODO_PRODUCT_FREELANCER", name: "Railor Freelancer", description: "Railor Freelancer plan, billed monthly.", price: monthly(699) },
  { env: "DODO_PRODUCT_PLUS_IN", name: "Railor Personal India", description: "Personal billed monthly in INR.", price: monthly(9900, "INR") },
  { env: "DODO_PRODUCT_FREELANCER_IN", name: "Railor Freelancer India", description: "Freelancer billed monthly in INR.", price: monthly(29900, "INR") },
  { env: "DODO_PRODUCT_BUSINESS", name: "Railor Business", description: "Railor Business plan, billed monthly.", price: monthly(4900) },
  {
    env: "DODO_PRODUCT_TOP_UP",
    name: "Railor wallet top-up",
    description: "Credit for Railor’s pay-per-use features.",
    // Pay-what-you-want is what lets the app charge the amount the customer picked.
    price: { type: "one_time_price", price: 200, currency: "USD", discount: 0, purchasing_power_parity: false, pay_what_you_want: true },
  },
];

export function modeOf(apiKey, declared) {
  const wanted = declared?.toLowerCase();
  if (wanted === "live_mode" || wanted === "test_mode") return wanted;
  if (apiKey.startsWith("dodo_live_")) return "live_mode";
  if (apiKey.startsWith("dodo_test_")) return "test_mode";
  throw new Error("This key has no dodo_live_ or dodo_test_ prefix. Set DODO_PAYMENTS_ENVIRONMENT to live_mode or test_mode.");
}

/** Finds or creates the products and the webhook. Returns the settings the app reads. */
export async function setup({ apiKey, mode, webhookUrl = WEBHOOK_URL, fetcher = fetch, log = console.log }) {
  const base = mode === "live_mode" ? "https://live.dodopayments.com" : "https://test.dodopayments.com";
  const call = async (method, route, body) => {
    const response = await fetcher(`${base}${route}`, {
      method,
      headers: { authorization: `Bearer ${apiKey}`, "content-type": "application/json" },
      body: body ? JSON.stringify(body) : undefined,
    });
    const text = await response.text();
    if (!response.ok) {
      const hint = response.status === 401 || response.status === 403 ? " Check the key belongs to this mode and the business is approved for it." : "";
      throw new Error(`Dodo ${method} ${route.split("?")[0]} returned ${response.status}.${hint} ${text.slice(0, 300)}`);
    }
    return text ? JSON.parse(text) : {};
  };

  const existing = [];
  for (let page = 0; page < 20; page += 1) {
    const items = (await call("GET", `/products?page_size=100&page_number=${page}`)).items ?? [];
    existing.push(...items);
    if (items.length < 100) break;
  }

  const settings = { DODO_PAYMENTS_ENVIRONMENT: mode };
  for (const product of PRODUCTS) {
    const recurring = product.price.type === "recurring_price";
    const found = existing.find((item) => item.name === product.name && item.is_recurring === recurring);
    if (found) {
      const detail = found.price_detail ?? {};
      if (!recurring && detail.pay_what_you_want !== true) {
        throw new Error(`"${product.name}" exists but is not pay-what-you-want, so every top-up would charge a fixed price. Change it in the Dodo dashboard, or rename it and run this again.`);
      }
      if (recurring && (found.trial_period_days ?? detail.trial_period_days ?? 0) > 0) {
        throw new Error(`Disable the trial on "${product.name}" before using it for paid checkout.`);
      }
      const price = found.price ?? detail.price;
      const currency = found.currency ?? detail.currency;
      if (currency && currency !== product.price.currency) throw new Error(`Wrong currency for ${product.name}`);
      if (recurring && price !== product.price.price) {
        throw new Error(`"${product.name}" exists at ${price} cents, but Railor sells it for ${product.price.price}. Change one of them first.`);
      }
      settings[product.env] = found.product_id;
      if (!recurring && price !== product.price.price) {
        await call("PATCH", `/products/${encodeURIComponent(found.product_id)}`, { price: product.price });
        log(`updated  ${product.name} minimum to ${product.price.price} cents`);
      } else log(`kept     ${product.name}  ${found.product_id}`);
      continue;
    }
    const created = await call("POST", "/products", { name: product.name, description: product.description, tax_category: "saas", price: product.price });
    settings[product.env] = created.product_id;
    log(`created  ${product.name}  ${created.product_id}`);
  }

  const hooks = (await call("GET", "/webhooks?limit=100")).data ?? [];
  let hook = hooks.find((item) => item.url === webhookUrl && !item.disabled);
  if (hook) log(`kept     webhook ${webhookUrl}`);
  else {
    hook = await call("POST", "/webhooks", { url: webhookUrl, description: "Railor billing" });
    log(`created  webhook ${webhookUrl}`);
  }
  settings.DODO_PAYMENTS_WEBHOOK_KEY = (await call("GET", `/webhooks/${encodeURIComponent(hook.id)}/secret`)).secret;
  if (!settings.DODO_PAYMENTS_WEBHOOK_KEY) throw new Error("Dodo returned no signing secret for the webhook.");
  return settings;
}

async function main() {
  const args = process.argv.slice(2);
  const option = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);
  const envFile = path.resolve(option("--env-file") ?? ".env");
  const values = { ...readEnvFile(envFile), ...process.env };
  const apiKey = values.DODO_PAYMENTS_API_KEY?.trim();
  if (!apiKey) throw new Error(`No DODO_PAYMENTS_API_KEY in ${envFile}. Add one line: DODO_PAYMENTS_API_KEY=<your key>`);
  const mode = modeOf(apiKey, values.DODO_PAYMENTS_ENVIRONMENT);
  if (args.includes("--publish") && mode !== "live_mode") {
    throw new Error("This is a test-mode key. The live site refuses test payments, so there is nothing to publish.");
  }

  console.log(`Dodo Payments, ${mode}`);
  const settings = await setup({ apiKey, mode, webhookUrl: option("--url") ?? WEBHOOK_URL });
  const out = path.join(path.dirname(envFile), ".env.dodo.local");
  writeFileSync(out, `${Object.entries(settings).map(([name, value]) => `${name}=${value}`).join("\n")}\n`);
  console.log(`Settings written to ${out}`);

  if (args.includes("--publish")) {
    const { DODO_PAYMENTS_WEBHOOK_KEY, ...plain } = settings;
    publish({ secrets: { DODO_PAYMENTS_API_KEY: apiKey, DODO_PAYMENTS_WEBHOOK_KEY }, plain });
    console.log("Published to Cloud Run. The payment buttons are on once the new revision is serving.");
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}
