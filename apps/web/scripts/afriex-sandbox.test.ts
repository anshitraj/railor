import { expect, it, vi } from "vitest";
import { checkAfriexSandbox } from "./afriex-sandbox";

const config = { pair: "USD-GHS", key: "synthetic-key-only" };
const valid = {
  anchor: "source", indicative: true, sourceCurrency: "USD", destinationCurrency: "GHS",
  sourceAmount: "1000.00", destinationAmount: "7456.789", rate: "7.456789", payoutAmount: "7456.78",
};
const quote = (changes: Record<string, unknown> = {}) => Response.json({ data: { ...valid, ...changes } });

it.each(["USD-GHS", "GBP-GHS", "USD-KES", "GBP-KES", "USD-NGN", "GBP-NGN", "EUR-NGN"])(
  "limits %s to a single anonymous bank-channel test read with no participant or withdrawal", async pair => {
    const from = pair.slice(0, 3), to = pair.slice(4);
    const send = vi.fn<typeof fetch>().mockResolvedValue(quote({
      sourceCurrency: from, destinationCurrency: to, privateField: "synthetic-only",
    }));
    const result = await checkAfriexSandbox({ ...config, pair }, send);
    expect(result).toEqual({ ok: true, sandbox: true, pair, scope: "indicative-wallet-to-bank", hasFee: false });
    expect(send).toHaveBeenCalledTimes(1);
    const [url, options] = send.mock.calls[0]!;
    expect(options).toMatchObject({ method: "GET", redirect: "error", credentials: "omit", cache: "no-store",
      headers: { Accept: "application/json", "x-api-key": config.key, "x-api-version": "2026-05-18" } });
    expect(options?.body).toBeUndefined();
    const request = new URL(String(url));
    expect(request.origin + request.pathname).toBe("https://sandbox.api.afriex.com/api/v1/transaction/quote");
    expect([...request.searchParams]).toEqual([
      ["sourceCurrency", from], ["destinationCurrency", to], ["sourceAmount", "1000"],
      ["destinationChannel", "BANK_ACCOUNT"], ["destinationCountry", to.slice(0, 2)],
    ]);
  });

it("requires a scoped currency pair and a test credential before any request", async () => {
  const send = vi.fn<typeof fetch>();
  for (const pair of ["USD-EUR", "EUR-GHS", "usd-ghs", "USD-GHS&customerId=untrusted", "constructor", "", undefined]) {
    expect((await checkAfriexSandbox({ ...config, pair }, send)).ok).toBe(false);
  }
  for (const key of ["live_synthetic", "prod-synthetic", "synthetic\nkey", " ", "", undefined]) {
    expect((await checkAfriexSandbox({ ...config, key }, send)).ok).toBe(false);
  }
  expect(send).not.toHaveBeenCalled();
});

it("checks truncation for separate and deducted fees, without returning money amounts or account identifiers", async () => {
  for (const payoutAmount of ["7456.78", "7449.33"]) {
    const result = await checkAfriexSandbox(config, async () => quote({ fee: "1", payoutAmount,
      destinationCountry: "GH", destinationChannel: "BANK_ACCOUNT" }));
    expect(result).toEqual({ ok: true, sandbox: true, pair: config.pair, scope: "indicative-wallet-to-bank", hasFee: true });
  }
});

it("rejects inexact budgets, unmatched methods and route, unknown pricing and impossible payouts", async () => {
  for (const changes of [{ anchor: "destination" }, { indicative: false }, { indicative: undefined },
    { sourceCurrency: "EUR" }, { destinationCurrency: "KES" }, { destinationCountry: "KE" },
    { destinationChannel: "MOBILE_MONEY" }, { fee: "1000" }, { fee: "-1" }, { fee: null },
    { rate: "0" }, { rate: "7.2" }, { rate: "NaN" }, { sourceAmount: "1000.000000000000000001" },
    { sourceAmount: "1e3" }, { destinationAmount: "-4" }, { sourceAmount: 1000 },
    { payoutAmount: "7456.79" }, { payoutAmount: "7456.789" }, { payoutAmount: "1", fee: "1" },
    { payoutAmount: "0" }, { payoutAmount: undefined }]) {
    expect((await checkAfriexSandbox(config, async () => quote(changes))).ok).toBe(false);
  }
});

it("does not follow redirects, retry, leak a failure body or accept a malformed response", async () => {
  const secret = "synthetic-private";
  for (const r of [new Response(secret, { status: 302, headers: { Location: "https://example.invalid" } }),
    new Response(secret, { status: 401 }), new Response(secret, { status: 422 }), new Response(secret, { status: 429 }),
    new Response(secret), new Response(secret, { headers: { "Content-Type": "application/json" } }),
    Response.json({ data: valid, extra: secret.repeat(10_000) }), null]) {
    const send = vi.fn<typeof fetch>(async () => { if (!r) throw new Error(config.key); return r; });
    const result = await checkAfriexSandbox(config, send);
    expect(result).toMatchObject({ ok: false, sandbox: true });
    expect(JSON.stringify(result)).not.toMatch(/synthetic|7456|example.invalid/i);
    expect(send).toHaveBeenCalledTimes(1);
  }
});
