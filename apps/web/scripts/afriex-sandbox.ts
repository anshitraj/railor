/**
 * Test-mode readiness only. No customer, payment method or transfer is created.
 * https://docs.afriex.com/api-reference/endpoint/transactions/quote
 * https://docs.afriex.com/api-reference/permissions
 */
import { z } from "zod";
import { readSandboxQuoteResponse } from "./sandbox-quote-response";

const endpoint = "https://sandbox.api.afriex.com/api/v1/transaction/quote";
const destinations = { GHS: "GH", KES: "KE", NGN: "NG" } as const;
const attempts = new Set(["USD-GHS", "GBP-GHS", "USD-KES", "GBP-KES", "USD-NGN", "GBP-NGN", "EUR-NGN"]);
const decimal = z.string().regex(/^(?:0|[1-9]\d{0,11})(?:\.\d{1,18})?$/);
const shape = z.object({ data: z.object({
  anchor: z.literal("source"), indicative: z.literal(true),
  sourceCurrency: z.string(), destinationCurrency: z.string(),
  destinationCountry: z.string().optional(), destinationChannel: z.literal("BANK_ACCOUNT").optional(),
  sourceAmount: decimal, destinationAmount: decimal, rate: decimal, fee: decimal.optional(), payoutAmount: decimal,
}) });

export async function checkAfriexSandbox(
  { pair, key }: { pair?: string; key?: string }, send: typeof fetch = fetch,
) {
  const fail = (reason: string) => ({ ok: false, sandbox: true, reason });
  if (!pair || !attempts.has(pair)) return fail("Unsupported sandbox pair");
  if (!key || !/^[A-Za-z0-9._~+/-]{8,4096}={0,2}$/.test(key) || /^(?:sk_)?(?:live|prod)[_-]/i.test(key)) {
    return fail("Missing or invalid sandbox key");
  }
  const sourceCurrency = pair.slice(0, 3), destinationCurrency = pair.slice(4);
  const destinationCountry = destinations[destinationCurrency as keyof typeof destinations];
  try {
    const url = new URL(endpoint);
    url.search = new URLSearchParams({
      sourceCurrency, destinationCurrency, sourceAmount: "1000",
      destinationChannel: "BANK_ACCOUNT", destinationCountry,
    }).toString();
    const response = await send(url, {
      method: "GET", cache: "no-store", credentials: "omit", redirect: "error", signal: AbortSignal.timeout(10_000),
      headers: { Accept: "application/json", "x-api-key": key, "x-api-version": "2026-05-18" },
    });
    if (response.status !== 200 || response.redirected) {
      await response.body?.cancel();
      return fail(response.redirected ? "Unexpected redirect" : "Sandbox HTTP " + response.status);
    }
    const parsed = shape.safeParse(await readSandboxQuoteResponse(response));
    if (!parsed.success) return fail("Invalid sandbox quote");
    const q = parsed.data.data;
    if (q.sourceCurrency !== sourceCurrency || q.destinationCurrency !== destinationCurrency ||
        (q.destinationCountry !== undefined && q.destinationCountry !== destinationCountry) ||
        !/^1000(?:\.0+)?$/.test(q.sourceAmount)) return fail("Unmatched sandbox quote");
    // Fixed-point checks avoid accepting a payout that rounds up rather than
    // truncating to two decimals. A fee can be taken from the payout itself.
    const units = (v: string) => {
      const [whole, fraction = ""] = v.split(".");
      return BigInt(whole + fraction.padEnd(18, "0"));
    };
    const scale = units("1"), cent = scale / BigInt(100);
    const amount = units(q.destinationAmount), payout = units(q.payoutAmount), rate = units(q.rate);
    const fee = units(q.fee ?? "0");
    const difference = amount - rate * BigInt(1000);
    const before = amount / cent * cent;
    const after = (amount * scale - fee * rate) / (scale * cent) * cent;
    if (amount <= 0 || rate <= 0 || payout <= 0 || payout % cent !== BigInt(0) ||
        payout > amount || difference >= cent || difference <= -cent || fee >= units("1000") ||
        (payout !== before && payout !== after)) return fail("Inconsistent sandbox amounts");
    // The response is deliberately not a PriceRow. Wallet quotes without
    // a recipient are indicative even when the bank channel was requested.
    return { ok: true, sandbox: true, pair, scope: "indicative-wallet-to-bank", hasFee: fee > 0 };
  } catch {
    return fail("Sandbox request or response failed");
  }
}
