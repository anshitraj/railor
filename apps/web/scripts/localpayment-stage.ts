/**
 * Stage contract check only. Never execute a payout or retain the rate token.
 * https://docs.localpayment.com/docs/quote-currency-conversion
 * https://docs.localpayment.com/docs/payouts-coverage
 */
import { z } from "zod";
import { readSandboxQuoteResponse } from "./sandbox-quote-response";

const endpoint = "https://api.stage.localpayment.com/api/fx/currency-exchange/payout";
const banks = {
  BRL: ["0030", "0031"],        // TED and Pix
  COP: ["0060", "0061", "0062"], // ACH/intrabank, Transfiya and Bre-B
  DOP: ["0080", "0081"],        // ACH and LBTR
  MXN: ["0130"],                // SPEI
} as const;

export function stageCurrency(value: string | undefined): value is keyof typeof banks {
  return !!value && Object.hasOwn(banks, value);
}

const account = z.string().regex(/^[A-Za-z0-9_-]{1,80}$/);
const timestamp = z.string().datetime({ offset: true });
const responseShape = z.object({
  transactionType: z.string().regex(/^payout$/i),
  exchangeRateToken: z.string().trim().min(1).max(4096),
  sourceCurrency: z.literal("USD"), accountNumber: account,
  creationDate: timestamp, expirationDate: timestamp,
  quotes: z.array(z.object({
    paymentMethodCode: z.string().regex(/^\d{4}$/),
    quoteCurrency: z.string().regex(/^[A-Z]{3}$/),
    quoteAccountNumber: account.optional(),
    rate: z.number().finite().positive(),
  })).min(1).max(100),
});

type StageRequest = { to?: string; sourceAccount?: string; quoteAccount?: string; token?: string };

export async function checkLocalpaymentStage(
  { to, token, sourceAccount, quoteAccount }: StageRequest, send: typeof fetch = fetch,
) {
  const fail = (reason: string) => ({ ok: false, stage: true, reason });
  if (!stageCurrency(to)) return fail("Unsupported Stage currency");
  if (!token || !/^[A-Za-z0-9._~+/-]{8,4096}={0,2}$/.test(token) ||
      !sourceAccount || !quoteAccount || sourceAccount === quoteAccount ||
      !account.safeParse(sourceAccount).success || !account.safeParse(quoteAccount).success) {
    return fail("Missing or invalid Stage credentials");
  }
  // Only a fixed host and four documented query parameters. Do not print URLs,
  // responses, tokens, rates, account identifiers or exceptions from fetch.
  try {
    const url = new URL(endpoint);
    url.search = new URLSearchParams({
      sourceCurrency: "USD", quoteCurrency: to, accountNumber: sourceAccount, quoteAccountNumber: quoteAccount,
    }).toString();
    const started = Date.now();
    const response = await send(url, {
      method: "GET", cache: "no-store", credentials: "omit", redirect: "error", signal: AbortSignal.timeout(12_000),
      headers: { Accept: "application/json", Authorization: "Bearer " + token },
    });
    if (response.status !== 200) {
      await response.body?.cancel();
      return fail("Stage HTTP " + response.status);
    }
    const parsed = responseShape.safeParse(await readSandboxQuoteResponse(response));
    if (!parsed.success || parsed.data.accountNumber !== sourceAccount) return fail("Invalid Stage quote");
    const { creationDate, expirationDate, quotes } = parsed.data;
    const created = Date.parse(creationDate), expires = Date.parse(expirationDate), now = Date.now();
    if (!Number.isFinite(created) || !Number.isFinite(expires) || created < started - 60_000 ||
        created > now + 5_000 || expires <= now || expires - created < 10_000 || expires - created > 86_400_000) {
      return fail("Stale or invalid Stage quote window");
    }
    const codes = new Set<string>();
    for (const item of quotes) {
      if (item.quoteCurrency !== to || (item.quoteAccountNumber !== undefined && item.quoteAccountNumber !== quoteAccount) ||
          codes.has(item.paymentMethodCode)) return fail("Unmatched or duplicate Stage quote");
      codes.add(item.paymentMethodCode);
    }
    const bankMethods = banks[to].filter(code => codes.has(code));
    if (!bankMethods.length) return fail("Stage returned no recognised bank method");
    // Method availability in a test environment cannot establish a live price.
    return { ok: true, stage: true, currency: to, bankMethods, scope: "fx-only" };
  } catch {
    return fail("Stage request or response failed");
  }
}
