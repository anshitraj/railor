import { createHmac } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { constructEvent, Railor, RailorSignatureError, signWebhookPayload, verifyWebhookSignature } from "./index.js";

const secret = "whsec_fixture";
const body = JSON.stringify({ id: "evt_1", type: "payment.submitted", data: { id: "pay_1" } });
const now = 1_800_000_000_000;
const t = now / 1000;

describe("webhook verification", () => {
  it("matches the signature Railor's server produces", async () => {
    const server = `t=${t},v1=${createHmac("sha256", secret).update(`${t}.${body}`).digest("hex")}`;
    expect(await signWebhookPayload(secret, t, body)).toBe(server);
    expect(await verifyWebhookSignature(secret, server, body, { now })).toBe(true);
  });

  it("rejects a tampered body, a wrong secret, a stale timestamp and a malformed header", async () => {
    const header = await signWebhookPayload(secret, t, body);
    expect(await verifyWebhookSignature(secret, header, body + " ", { now })).toBe(false);
    expect(await verifyWebhookSignature("other", header, body, { now })).toBe(false);
    expect(await verifyWebhookSignature(secret, header, body, { now: now + 301_000 })).toBe(false);
    expect(await verifyWebhookSignature(secret, header, body, { now: now + 301_000, toleranceSeconds: 600 })).toBe(true);
    expect(await verifyWebhookSignature(secret, "garbage", body, { now })).toBe(false);
    expect(await verifyWebhookSignature(secret, `t=${t}`, body, { now })).toBe(false);
  });

  it("constructEvent returns the parsed event or throws RailorSignatureError", async () => {
    const header = await signWebhookPayload(secret, t, body);
    await expect(constructEvent(secret, header, body, { now })).resolves.toMatchObject({ type: "payment.submitted", data: { id: "pay_1" } });
    await expect(constructEvent(secret, null, body, { now })).rejects.toBeInstanceOf(RailorSignatureError);
    await expect(constructEvent(secret, header, "{}", { now })).rejects.toBeInstanceOf(RailorSignatureError);
  });
});

describe("search, quote, connections and policy simulation", () => {
  const make = (response: unknown = { object: "list", data: [], has_more: false }) => {
    const calls: Array<{ url: string; init: RequestInit }> = [];
    const impl = vi.fn(async (url: string, init: RequestInit) => {
      calls.push({ url, init });
      return new Response(JSON.stringify(response), { status: 200 });
    }) as unknown as typeof fetch;
    return { calls, railor: new Railor({ apiKey: "k", baseUrl: "http://x", fetch: impl }) };
  };
  const intent = { sourceEntityCountry: "IN", destinationCountry: "AE", amount: 10 };

  it("posts to the right paths with snake_case bodies", async () => {
    const { railor, calls } = make();
    await railor.search({ intent, policyId: "pol_1" });
    await railor.quote({ sourceAsset: "USDC", destinationCurrency: "AED", amount: 5 });
    await railor.connections.list();
    await railor.policies.simulate("pol_1", { intent, versionIdB: "v2", rulesB: { a: 1 } });
    expect(calls.map((c) => `${c.init.method} ${c.url}`)).toEqual([
      "POST http://x/v1/search", "POST http://x/v1/quote", "GET http://x/v1/connections", "POST http://x/v1/policies/pol_1/simulate",
    ]);
    expect(JSON.parse(String(calls[0]!.init.body))).toEqual({ intent, policy_id: "pol_1" });
    expect(JSON.parse(String(calls[1]!.init.body))).toEqual({ source_asset: "USDC", destination_currency: "AED", amount: 5 });
    expect(JSON.parse(String(calls[3]!.init.body))).toEqual({ intent, version_id_b: "v2", rules_b: { a: 1 } });
  });
});
