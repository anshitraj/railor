/**
 * Manual check of Veem's sandbox quote contract. No production endpoint,
 * customer details, transfers, database access or public price output.
 * https://developer.veem.com/docs/generate-payment-quote
 */
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { destinationFor, originFor, schedule } from "../lib/collection-plan";

const endpoint = "https://sandbox-api.veem.com/veem/v1.2/exchangerates/quote/bulk";
const sample = schedule.map(entry => entry.ticket)
  .filter(t => t.profile === "business" && t.from === "USD" && originFor(t) === "US")
  .map(t => ({ fromAmount: t.amount, fromCurrency: "USD", fromCountry: "US",
    toCurrency: t.to, toCountry: destinationFor(t) }));
const money = z.object({ number: z.number().positive(), currency: z.string().regex(/^[A-Z]{3}$/) });
const quote = z.object({ payerAmount: money, payeeAmount: money, usdAmount: money, veemRate: z.number().positive() });
const maxBytes = 128 * 1024;

async function readQuotes(response: Response): Promise<unknown> {
  if (!response.body || !/^application\/json(?:\s*;|$)/i.test(response.headers.get("content-type") ?? "") ||
      Number(response.headers.get("content-length")) > maxBytes) {
    await response.body?.cancel();
    return null;
  }
  const reader = response.body.getReader();
  const bytes = new Uint8Array(maxBytes);
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > maxBytes) {
      await reader.cancel();
      return null;
    }
    bytes.set(value, size - value.length);
  }
  return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes.subarray(0, size)));
}

type Config = { account?: string; token?: string; to?: string };

// Only statuses and identifiers for the fixed synthetic requests can leave this module.
export async function checkVeemSandbox({ account, token, to }: Config, send: typeof fetch = fetch) {
  const fail = (reason: string) => ({ ok: false, reason });
  const payerAccountId = Number(account);
  if (!token || !/^[A-Za-z0-9._~+/-]{8,4096}={0,2}$/.test(token) ||
      !account || !/^[1-9]\d*$/.test(account) || !Number.isSafeInteger(payerAccountId)) {
    return fail("Missing or invalid sandbox credentials");
  }
  const requests = sample.filter(t => to === undefined || t.toCurrency === to).map(t => ({ ...t, payerAccountId }));
  const keys = requests.map(t => "USD-" + t.toCurrency + "@" + t.fromAmount);
  // The response does not echo the country, so never allow ambiguous currency and budget matches.
  if (!requests.length || new Set(keys).size !== requests.length ||
      requests.some(t => !t.toCountry || !/^[A-Z]{2}$/.test(t.toCountry))) return fail("Invalid sandbox sample");

  try {
    const response = await send(endpoint, {
      method: "POST", cache: "no-store", redirect: "error", signal: AbortSignal.timeout(15_000),
      headers: { Authorization: "Bearer " + token, "X-Request-Id": randomUUID(), "Content-Type": "application/json" },
      body: JSON.stringify({ requests }),
    });
    if (response.status !== 200) {
      await response.body?.cancel();
      return fail("Sandbox HTTP " + response.status);
    }
    const data = await readQuotes(response);
    if (!Array.isArray(data) || data.length > requests.length) return fail("Invalid sandbox response");

    // Match by debit and destination currency. Veem's documented bulk example returns out of order.
    const matches = new Map<string, string>();
    for (const row of data) {
      const parsed = quote.safeParse(row);
      if (!parsed.success) return fail("Invalid sandbox quote");
      const { payerAmount, payeeAmount, usdAmount, veemRate } = parsed.data;
      const key = "USD-" + payeeAmount.currency + "@" + payerAmount.number;
      if (!keys.includes(key) || matches.has(key) || payerAmount.currency !== "USD" ||
          usdAmount.currency !== "USD" || usdAmount.number !== payerAmount.number) {
        return fail("Unmatched or duplicate sandbox quote");
      }
      // Allow minor-unit rounding and six decimal places for FX. A difference
      // can signal fees or another rate convention and needs provider review.
      const unit = ["JPY", "VND"].includes(payeeAmount.currency) ? 1 : 0.01;
      const tolerance = unit / 2 + payerAmount.number * 0.0000005 + 1e-8;
      const difference = Math.abs(payerAmount.number * veemRate - payeeAmount.number);
      matches.set(key, difference <= tolerance ? "matched" : "review");
    }
    const cases = keys.map(id => ({ id, status: matches.get(id) ?? "missing" }));
    const matched = cases.filter(c => c.status === "matched").length;
    return { ok: matched === cases.length, sandbox: true, matched, requested: cases.length, cases };
  } catch {
    return fail("Sandbox request or response failed");
  }
}
