import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PriceCheckInput } from "../pricing.js";
import { calculatorPause } from "../public-pricing/calculator-pause.js";
import { clearSharedCache } from "../public-pricing/shared-cache.js";
import { instaremPublicPrice, singxPublicPrice } from "../public-pricing/retail-calculators.js";
import { remitlyBusinessPrice, remitlyPublicPrice, usBankRemittanceRows } from "../public-pricing/us-bank-remittances.js";

const now = new Date("2026-01-02T10:00:00Z");
const at = (seconds: number) => new Date(now.getTime() + seconds * 1000);
const input: PriceCheckInput = {
  sourceCurrency: "USD", destinationCurrency: "PHP", destinationCountry: "PH", amount: 800,
  context: { country: "US", direction: "send", profile: "business", purpose: "services" },
};
const quote = () => Response.json({ estimate: {
  conduit: { source_country: "USA", target_country: "PHL", source_currency: { alpha3: "USD" }, target_currency: { alpha3: "PHP" } },
  pay_in_method: "BANK", pay_out_method: "BANK_DEPOSIT", send_amount: "800", receive_amount: "40000", total_charge_amount: "800",
  exchange_rate: { base_rate: "50", promotional_exchange_rate: null, capped_promotional_exchange_rate_amount: null },
  fee: { total_fee_amount: "0" }, discount: null, tax_details: null,
} });

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now });
  clearSharedCache();
});
afterEach(() => { clearSharedCache(); vi.useRealTimers(); });

describe("public calculator backoff", () => {
  it.each(["180", at(180).toUTCString()])("honours the full Retry-After value %s across personal, bank and business requests", async retry => {
    const busy = vi.fn<typeof fetch>(async url => String(url).includes("api.remitly.com")
      ? new Response(null, { status: 429, headers: { "Retry-After": retry } }) : new Response(null, { status: 404 }));
    await usBankRemittanceRows("PHP", input.amount, busy, now);
    expect(busy.mock.calls.filter(([url]) => String(url).includes("api.remitly.com"))).toHaveLength(1);
    vi.setSystemTime(at(90));
    const available = vi.fn<typeof fetch>(async () => quote());
    expect(await remitlyBusinessPrice(input, available, at(90))).toBeNull();
    expect(await remitlyPublicPrice({ ...input, sourceCurrency: "GBP", context: {
      direction: "send", purpose: "personal", profile: "personal", country: "GB",
    } }, available, at(90))).toBeNull();
    expect(available).not.toHaveBeenCalled();
    vi.setSystemTime(at(180));
    expect(await remitlyBusinessPrice(input, available, at(180))).toMatchObject({ observedAt: at(180).toISOString() });
  });

  it("keeps the original observation and expiry on a temporary error for the same transfer only", async () => {
    const original = await remitlyBusinessPrice(input, async () => quote(), now);
    expect(original?.observedAt).toBe(now.toISOString());
    const timeout: typeof fetch = async () => { throw new DOMException("Synthetic timeout", "TimeoutError"); };
    expect(await remitlyBusinessPrice(input, timeout, at(200))).toEqual(original);
    const unavailable: typeof fetch = async () => new Response(null, { status: 503 });
    expect(await remitlyBusinessPrice(input, unavailable, at(239))).toEqual(original);
    expect(await remitlyBusinessPrice({ ...input, amount: 801 }, unavailable, at(240))).toBeNull();
    expect(await remitlyBusinessPrice(input, unavailable, at(-1))).toBeNull();
    expect(await remitlyBusinessPrice(input, unavailable, at(900))).toBeNull();
  });

  it("shares the same business bank request across filters without sharing profile changes", async () => {
    const read = vi.fn<typeof fetch>(async () => quote());
    const bank = { ...input, context: { ...input.context!, paymentMethod: "local_bank" as const } };
    const card = { ...input, context: { ...input.context!, paymentMethod: "card" as const } };
    const [first, second] = await Promise.all([input, bank].map(q => remitlyBusinessPrice(q, read, now, true)));
    expect(first?.recipientAmount).toBe(40000);
    expect(second).toEqual(first);
    first!.notes.push("local account change");
    expect(second!.notes).not.toContain("local account change");
    expect(await remitlyBusinessPrice(card, read, now, true)).toBeNull();
    expect(read).toHaveBeenCalledTimes(1);
    vi.setSystemTime(at(70));
    const denied = async () => new Response(null, { status: 403 });
    expect(await remitlyBusinessPrice({ ...input, amount: 1200 }, denied, at(70), true)).toBeNull();
    expect(await remitlyBusinessPrice(bank, read, at(71), true)).toBeNull();
    expect(read).toHaveBeenCalledTimes(1);
  });

  it("never extends a business quote when a refresh fails immediately before expiry", async () => {
    const read = vi.fn<typeof fetch>(async () => new Response(null, { status: 503 })).mockResolvedValueOnce(quote());
    const first = await remitlyBusinessPrice(input, read, now, true);
    vi.setSystemTime(at(899));
    expect(await remitlyBusinessPrice(input, read, at(899), true)).toEqual(first);
    vi.setSystemTime(at(900));
    expect(await remitlyBusinessPrice(input, read, at(900), true)).toBeNull();
    expect(read).toHaveBeenCalledTimes(3);
  });

  it.each([401, 403, 404, 422, 200])("does not revive an old price after a refusal or invalid replacement (%s)", async status => {
    expect(await remitlyBusinessPrice(input, async () => quote(), now)).not.toBeNull();
    const denied: typeof fetch = async () => Response.json({ invalid: true }, { status });
    expect(await remitlyBusinessPrice(input, denied, at(10))).toBeNull();
    expect(await remitlyBusinessPrice(input, async () => new Response(null, { status: 429 }), at(12))).toBeNull();
  });

  it("stops repeating access denials across amounts without pausing other providers", async () => {
    const asia = { ...input, sourceCurrency: "SGD", context: { ...input.context!, country: "SG" } };
    const denied = vi.fn<typeof fetch>(async () => new Response(null, { status: 403 }));
    for (const adapter of [instaremPublicPrice, singxPublicPrice]) {
      expect(await adapter(asia, denied, now)).toBeNull();
      expect(await adapter({ ...asia, amount: 100 }, denied, now)).toBeNull();
    }
    expect(denied).toHaveBeenCalledTimes(2);
    expect(await remitlyBusinessPrice(input, async () => quote(), now)).not.toBeNull();
    vi.setSystemTime(at(3600));
    await singxPublicPrice(asia, denied, at(3600));
    expect(denied).toHaveBeenCalledTimes(3);
  });

  it("keeps the longest outstanding pause and ignores malformed headers", () => {
    const pause = calculatorPause();
    const store = (value: string) => pause.record(new Response(null, { status: 429, headers: { "Retry-After": value } }));
    store("320");
    store("invalid");
    store("1");
    vi.setSystemTime(at(319));
    expect(pause.active()).toBe(true);
    vi.setSystemTime(at(320));
    expect(pause.active()).toBe(false);
    store("999999999999999999999999");
    vi.setSystemTime(at(380));
    expect(pause.active()).toBe(false);
  });
});
