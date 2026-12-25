import { describe, expect, it, vi } from "vitest";
import { checkLocalpaymentStage } from "./localpayment-stage";

const req = { to: "COP", sourceAccount: "test-source", quoteAccount: "test-target", token: "synthetic_stage" };
const fixture = (to = "COP", code = "0060") => ({
  transactionType: "PayOut", sourceCurrency: "USD", accountNumber: req.sourceAccount,
  creationDate: new Date().toISOString(), expirationDate: new Date(Date.now() + 45_000).toISOString(),
  exchangeRateToken: "synthetic-rate-token",
  quotes: [{ paymentMethodCode: code, quoteCurrency: to, quoteAccountNumber: req.quoteAccount, rate: 1.234 }],
});

describe("Localpayment Stage bank FX check", () => {
  it.each([["BRL", "0030"], ["BRL", "0031"], ["COP", "0060"], ["COP", "0061"], ["COP", "0062"],
    ["DOP", "0080"], ["DOP", "0081"], ["MXN", "0130"]])("accepts a fresh %s method %s without retaining prices", async (to, code) => {
    const send = vi.fn(async (_url: URL | RequestInfo, _options?: RequestInit) => Response.json(fixture(to, code)));
    const expected = { ok: true, stage: true, currency: to, bankMethods: [code], scope: "fx-only" };
    expect(await checkLocalpaymentStage({ ...req, to }, send)).toEqual(expected);
    expect(send).toHaveBeenCalledOnce();
    const [url, options] = send.mock.calls[0]!;
    expect(String(url)).toBe("https://api.stage.localpayment.com/api/fx/currency-exchange/payout?" +
      "sourceCurrency=USD&quoteCurrency=" + to + "&accountNumber=test-source&quoteAccountNumber=test-target");
    expect(options).toMatchObject({ method: "GET", redirect: "error", cache: "no-store", credentials: "omit",
      headers: { Accept: "application/json", Authorization: "Bearer synthetic_stage" } });
    expect(options?.body).toBeUndefined();
    expect(options?.signal).toBeInstanceOf(AbortSignal);
  });

  it("uses only the country’s recognised bank transfer codes even if the response includes cash", async () => {
    const sample = fixture("MXN", "0130");
    const quotes = [{ ...sample.quotes[0], paymentMethodCode: "0119" },
      { quoteCurrency: "MXN", paymentMethodCode: "0130", rate: 9.87 }];
    const result = await checkLocalpaymentStage({ ...req, to: "MXN" }, async () =>
      Response.json({ ...sample, transactionType: "Payout", quotes, description: "synthetic" }));
    expect(result).toEqual({ ok: true, stage: true, currency: "MXN", bankMethods: ["0130"], scope: "fx-only" });
  });

  it("fails before network access with missing credentials, unknown destinations and mixed accounts", async () => {
    const send = vi.fn();
    for (const invalid of [{}, { ...req, to: "USD" }, { ...req, to: "constructor" }, { ...req, to: "COP/other" },
      { ...req, sourceAccount: "foo&x=y" }, { ...req, quoteAccount: req.sourceAccount },
      { ...req, quoteAccount: "" }, { ...req, token: "bad\nvalue" }, { ...req, token: "" }]) {
      expect((await checkLocalpaymentStage(invalid, send)).ok).toBe(false);
    }
    expect(send).not.toHaveBeenCalled();
  });

  it("rejects pay-ins, stale or invalid windows and responses that cannot verify a bank method", async () => {
    const data = fixture(), row = data.quotes[0]!;
    const iso = (delta: number) => new Date(Date.now() + delta).toISOString();
    for (const mismatch of [
      { transactionType: "PayIn" }, { transactionType: "CurrencyExchange" }, { sourceCurrency: "EUR" },
      { accountNumber: "different" }, { exchangeRateToken: " " }, { creationDate: iso(-600_000) },
      { expirationDate: iso(-1) }, { expirationDate: iso(172_800_000) }, { creationDate: iso(20_000) },
      { expirationDate: "2030-01-01" }, { expirationDate: iso(5_000) },
      { quotes: [] }, { quotes: [row, row] }, { quotes: [{ ...row, rate: 0 }] },
      { quotes: [{ ...row, rate: -1 }] }, { quotes: [{ ...row, rate: "1" }] },
      { quotes: [{ ...row, paymentMethodCode: "0080" }] }, { quotes: [{ ...row, paymentMethodCode: null }] },
      { quotes: [{ ...row, quoteCurrency: "DOP" }] }, { quotes: [{ ...row, quoteAccountNumber: "unexpected" }] },
    ]) {
      const result = await checkLocalpaymentStage(req, async () => Response.json({ ...data, ...mismatch }));
      expect(result.ok).toBe(false);
      expect(JSON.stringify(result)).not.toMatch(/test-source|test-target|synthetic|bankMethods|1\.234/);
    }
  });

  it("does not retry or echo request details, body data, errors or redirects", async () => {
    for (const res of [new Response("synthetic", { status: 403 }), new Response("synthetic", { status: 302 }),
      new Response("synthetic", { headers: { "content-type": "application/json" } }),
      new Response(JSON.stringify(fixture())), Response.json({ ...fixture(), huge: "a".repeat(150_000) }), null]) {
      const send = vi.fn(async () => {
        if (!res) throw new Error("https://example.test/?accountNumber=test-source");
        return res;
      });
      const result = await checkLocalpaymentStage(req, send);
      expect(send).toHaveBeenCalledOnce();
      expect(result.ok).toBe(false);
      expect(JSON.stringify(result)).not.toMatch(/synthetic|example\.test|test-source|test-target|bankMethods/);
    }
  });
});
