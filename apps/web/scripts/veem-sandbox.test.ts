import { describe, expect, it, vi } from "vitest";
import { checkVeemSandbox } from "./veem-sandbox";

const credentials = { account: "777777", token: "synthetic-test-only" };
const request = { ...credentials, to: "EUR" };
const stub = (to: string, amount: number) => ({
  payerAmount: { currency: "USD", number: amount },
  usdAmount: { currency: "USD", number: amount },
  payeeAmount: { currency: to, number: amount * 2 },
  veemRate: 2,
  bruid: "synthetic-opaque-id",
});
const first = stub("EUR", 1_000);
const second = stub("EUR", 10_000);

describe("Veem sandbox only", () => {
  it("sends one quote-only request for the scheduled US business sample and discards all price fields", async () => {
    const send = vi.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
      expect(url).toBe("https://sandbox-api.veem.com/veem/v1.2/exchangerates/quote/bulk");
      expect(init).toMatchObject({ method: "POST", redirect: "error", cache: "no-store" });
      const headers = new Headers(init?.headers);
      expect(headers.get("Authorization")).toBe("Bearer " + credentials.token);
      expect(headers.get("X-Request-Id")).toMatch(/^[0-9a-f-]{36}$/);
      expect(headers.get("content-type")).toBe("application/json");
      const { requests } = JSON.parse(String(init?.body));
      expect(requests).toHaveLength(26);
      expect(requests).toContainEqual({ fromCurrency: "USD", fromCountry: "US", fromAmount: 1000,
        toCurrency: "DOP", toCountry: "DO", payerAccountId: 777777 });
      return Response.json(requests.reverse().map((t: { toCurrency: string; fromAmount: number }) =>
        stub(t.toCurrency, t.fromAmount)));
    });
    const result = await checkVeemSandbox(credentials, send);
    expect(send).toHaveBeenCalledTimes(1);
    expect(result).toMatchObject({ ok: true, sandbox: true, requested: 26, matched: 26 });
    expect(JSON.stringify(result)).not.toMatch(/777777|synthetic|veemRate|bruid|payer|payee|2000/);
  });

  it("fails before fetching for unknown samples, invalid configuration and header injection", async () => {
    const send = vi.fn();
    for (const bad of [{}, { ...request, account: "1e5" }, { ...request, account: "9007199254740992" },
      { ...request, to: "ZZZ" }, { ...request, token: "invalid\r\nheader" }]) {
      expect((await checkVeemSandbox(bad, send)).ok).toBe(false);
    }
    expect(send).not.toHaveBeenCalled();
  });

  it("honours the optional destination and flags missing results and rate differences", async () => {
    const send = vi.fn(async () => Response.json([{ ...second, veemRate: 2.1 }]));
    const result = await checkVeemSandbox(request, send);
    expect(result).toEqual({ ok: false, sandbox: true, matched: 0, requested: 2, cases: [
      { id: "USD-EUR@1000", status: "missing" }, { id: "USD-EUR@10000", status: "review" },
    ] });
    const rounded = { ...stub("JPY", 1000), veemRate: 2.000497 };
    expect((await checkVeemSandbox({ ...request, to: "JPY" }, async () => Response.json([rounded]))).ok).toBe(true);
  });

  it("rejects unmatched, duplicate, malformed and inconsistent quotes", async () => {
    for (const data of [[first, first], [first, second, first], [stub("EUR", 350)],
      [stub("CAD", 1000)], [null], {}, [{ ...first, veemRate: "2" }], [{ ...first, veemRate: -2 }],
      [{ ...first, payerAmount: { currency: "INR", number: 1000 } }],
      [{ ...first, usdAmount: { currency: "USD", number: 999 } }]]) {
      const result = await checkVeemSandbox(request, async () => Response.json(data));
      expect(result.ok).toBe(false);
      expect(result).not.toHaveProperty("cases");
    }
  });

  it("never retries, returns or logs request data, quotes, provider errors or redirects", async () => {
    for (const value of [new Response("synthetic", { status: 403 }), new Response("synthetic", { status: 302 }),
      new Response("synthetic", { headers: { "content-type": "application/json" } }),
      new Response(JSON.stringify([first, second])), Response.json([{ ...first, extra: "a".repeat(140000) }, second]),
      null]) {
      const send = vi.fn(async () => {
        if (!value) throw new Error("synthetic provider failure");
        return value;
      });
      const result = await checkVeemSandbox(request, send);
      expect(result.ok).toBe(false);
      expect(send).toHaveBeenCalledOnce();
      expect(JSON.stringify(result)).not.toMatch(/synthetic|777777/);
    }
  });
});
