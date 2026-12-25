import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  authenticate: vi.fn(),
  history: vi.fn(),
  priceCheck: vi.fn(),
  midRate: vi.fn(),
  dailyRate: vi.fn(),
  quotes: vi.fn(),
  cashOut: vi.fn(),
  providerBySlug: vi.fn(),
  corridors: vi.fn(),
  summaries: vi.fn(),
  inputs: vi.fn(),
  reference: vi.fn(),
  changes: vi.fn(),
  usage: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("../../../lib/provider-history", () => ({ loadProviderHistory: mocks.history }));
vi.mock("../../../lib/cache", async (original) => ({
  ...(await original<typeof import("../../../lib/cache")>()),
  cached: (_key: string, _ttl: number, load: () => Promise<unknown>) => load(),
}));
vi.mock("../../../lib/api-auth", async (importOriginal) => ({ ...(await importOriginal<typeof import("../../../lib/api-auth")>()), authenticate: mocks.authenticate, recordUsage: mocks.usage }));
vi.mock("../../../lib/pricing", () => ({ runPriceCheck: mocks.priceCheck }));
vi.mock("../../../lib/india-exchange-quotes", () => ({ indiaExchangeQuotes: mocks.quotes }));
vi.mock("../../../lib/stablecoin-cash-out-quotes", () => ({ stablecoinCashOutQuote: mocks.cashOut }));
vi.mock("../../../lib/agent/knowledge", () => ({ safeLoadLiveAlerts: vi.fn(async () => []) }));
vi.mock("@railor/core", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@railor/core")>()),
  loadProviderBySlug: mocks.providerBySlug,
  searchCorridors: mocks.corridors,
  loadProviderSummaries: mocks.summaries,
  loadProviderInputs: mocks.inputs,
  loadReferenceData: mocks.reference,
  loadChangeFeed: mocks.changes,
  midMarketRate: mocks.midRate,
  publicMidMarketRate: mocks.dailyRate,
  sharePublicQuote: (_key: string, _ttl: number, read: () => Promise<unknown>) => read(),
}));

const { GET, POST } = await import("./route");
const publicMcp = await import("./public/route");
const { ApiError } = await import("../../../lib/api-auth");

const ctx = { organizationId: "org-1", keyId: "key-1", mode: "test" as const, requestId: "req_1", tier: "free" as const, verifiedChecks: false,
  allowance: { tier: "free" as const, perMinute: 60, perDay: 2000, remainingMinute: 59, remainingDay: 1999, resetMinute: 0, resetDay: 0 } };
const rpc = (body: unknown, headers: Record<string, string> = { authorization: "Bearer rail_test_x" }) =>
  POST(new Request("http://localhost/api/mcp", { method: "POST", headers: { "content-type": "application/json", ...headers }, body: typeof body === "string" ? body : JSON.stringify(body) }));
const call = (name: string, args: Record<string, unknown> = {}) => rpc({ jsonrpc: "2.0", id: 7, method: "tools/call", params: { name, arguments: args } });
const toolBody = async (response: Response) => {
  const json = await response.json();
  const text = json.result.content[0].text as string;
  let data: unknown = text;
  try { data = JSON.parse(text); } catch { /* plain-text error */ }
  return { isError: json.result.isError as boolean, data };
};

beforeEach(() => {
  for (const mock of Object.values(mocks)) mock.mockReset();
  mocks.authenticate.mockResolvedValue(ctx);
});

describe("public plugin MCP", () => {
  const url = "https://www.railor.xyz/api/mcp/public";
  const request = (method: string, params: object = {}) => publicMcp.POST(new Request(url, {
    method: "POST",
    headers: {
      "content-type": "application/json", "x-forwarded-for": "192.0.2.8",
      cookie: "railor_session=synthetic", authorization: "Bearer rlr_at_synthetic",
    },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
  }));

  it("offers editable, read-only examples on both endpoints without calling a tool", async () => {
    const init = await (await request("initialize")).json();
    expect(init.result.capabilities.prompts).toEqual({ listChanged: false });
    const list = (await (await request("prompts/list")).json()).result.prompts;
    expect(list).toHaveLength(10);
    expect(new Set(list.map((item: { name: string }) => item.name)).size).toBe(10);
    const standard = await rpc({ jsonrpc: "2.0", id: 1, method: "prompts/list" }, {});
    expect((await standard.json()).result.prompts).toEqual(list);
    for (const { name, description } of list) {
      const result = (await (await request("prompts/get", { name })).json()).result;
      expect(result.messages).toEqual([{ role: "user", content: { type: "text", text: description } }]);
      expect(description).not.toContain("{amount}");
    }
    const custom = await request("prompts/get", { name: "currency_conversion", arguments: { amount: "123.45" } });
    expect((await custom.json()).result.messages[0].content.text).toContain("123.45 GBP to EUR");
    expect(mocks.authenticate).not.toHaveBeenCalled();
    expect(mocks.priceCheck).not.toHaveBeenCalled();
    expect(mocks.midRate).not.toHaveBeenCalled();
    expect(mocks.history).not.toHaveBeenCalled();
  });

  it("rejects unknown prompts and accepts only the stated decimal amount argument", async () => {
    for (const args of [null, [], "hi", { note: "text" }, { amount: -10 }, { amount: "10000001" },
      { amount: "0" }, { amount: "10.001" }, { amount: "10 USD" }, { amount: "1e5" }]) {
      const result = await request("prompts/get", { name: "best_provider", arguments: args });
      expect((await result.json()).error.code).toBe(-32602);
    }
    for (const name of ["not_a_prompt", "get_price_history", "compare_providers"]) {
      const result = await request("prompts/get", { name, arguments: { amount: "20" } });
      expect((await result.json()).error.code).toBe(-32602);
    }
  });

  it("lists only the 13 anonymous tools on both discovery surfaces without a sign-in challenge", async () => {
    const init = await request("initialize", { protocolVersion: "2025-06-18" });
    expect(init.status).toBe(200);
    expect((await init.json()).result.instructions).not.toMatch(/get_price_history|OAuth/i);
    const tools = (await (await request("tools/list")).json()).result.tools;
    const names = tools.map((tool: { name: string }) => tool.name);
    expect(names).toEqual([
      "compare_prices", "stablecoin_offramps", "check_provider_price", "search_corridors",
      "check_eligibility", "search_providers", "compare_providers", "get_provider_capabilities",
      "get_provider_changes", "get_kyb_requirements", "get_supported_countries", "get_supported_currencies", "convert_currency",
    ]);
    expect((await (await publicMcp.GET(new Request(url))).json()).tools).toEqual(names);
    for (const tool of tools) {
      expect(tool.securitySchemes).toEqual([{ type: "noauth" }]);
      expect(tool._meta.securitySchemes).toEqual(tool.securitySchemes);
      expect(tool.annotations.readOnlyHint).toBe(true);
    }
    expect(mocks.authenticate).not.toHaveBeenCalled();
  });

  it("converts before fees without revealing the amount, using account data or requesting provider payouts", async () => {
    const observedAt = new Date(Date.now() - 10_000).toISOString();
    mocks.midRate.mockResolvedValue({ from: "GBP", to: "EUR", rate: 1.12, observedAt });
    const convert = (amount?: number) => toolBodyPromise({ source_currency: "gbp", destination_currency: "eur", amount });
    async function toolBodyPromise(args: object) {
      return toolBody(await request("tools/call", { name: "convert_currency", arguments: args }));
    }
    expect(await convert(500)).toMatchObject({ isError: false, data: {
      rate: 1.12, amount: 500, converted_amount: 560, before_fees: true, basis: "mid_market",
      source_currency: "GBP", destination_currency: "EUR", observed_at: observedAt, published_on: null,
    } });
    expect(await convert()).toMatchObject({ isError: false, data: { amount: 1, converted_amount: 1.12 } });
    expect(mocks.midRate).toHaveBeenCalledWith("GBP", "EUR");
    expect(mocks.priceCheck).not.toHaveBeenCalled();
    expect(mocks.history).not.toHaveBeenCalled();
    expect(mocks.dailyRate).not.toHaveBeenCalled();
  });

  it("labels a daily fallback and refuses to invent a conversion if neither rate is usable", async () => {
    const observedAt = new Date(Date.now() - 10_000).toISOString();
    const publishedOn = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
    const args = { source_currency: "GBP", destination_currency: "EUR", amount: 5 };
    mocks.midRate.mockResolvedValue({ from: "EUR", to: "GBP", rate: 4, observedAt });
    mocks.dailyRate.mockResolvedValueOnce({ rate: 1.1, source: "Daily reference", sourceUrl: "https://example.test/", observedAt, publishedOn });
    expect(await toolBody(await call("convert_currency", args))).toMatchObject({ isError: false, data: {
      converted_amount: 5.5, basis: "daily_reference", published_on: publishedOn, before_fees: true,
    } });
    mocks.midRate.mockResolvedValue({ from: "GBP", to: "EUR", rate: 1, observedAt: "2001-01-01" });
    mocks.dailyRate.mockResolvedValue(null);
    expect((await toolBody(await call("convert_currency", args))).isError).toBe(true);
    for (const patch of [{ amount: 0 }, { amount: true }, { source_currency: "GBP/" }, { destination_currency: "GBP" },
      { source_currency: "ZZZ" }]) {
      expect((await toolBody(await call("convert_currency", { ...args, ...patch }))).isError).toBe(true);
    }
    expect(mocks.midRate).toHaveBeenCalledTimes(2);
  });

  it.each(["get_price_history", "unlisted_tool"])("rejects direct calls to %s without reaching workspace data", async name => {
    const response = await request("tools/call", { name, arguments: { tier: "enterprise" } });
    expect(response.headers.has("www-authenticate")).toBe(false);
    expect((await response.json()).error.code).toBe(-32602);
    expect(mocks.authenticate).not.toHaveBeenCalled();
    expect(mocks.history).not.toHaveBeenCalled();
  });

  it("uses the shared anonymous network allowance and never forwards credentials or paid context", async () => {
    mocks.authenticate.mockResolvedValue({ ...ctx, verifiedChecks: true });
    const input = { sourceCurrency: "USD", destinationCurrency: "EUR", amount: 1000 };
    mocks.priceCheck.mockResolvedValue({ input, rows: [], unavailable: [], reference: null, generatedAt: new Date().toISOString() });
    const result = await toolBody(await request("tools/call", { name: "compare_prices", arguments: {
      source_currency: "USD", destination_currency: "EUR", amount: 1000, view: "compact",
    } }));
    expect(result.isError).toBe(false);
    expect(mocks.authenticate).toHaveBeenCalledWith(expect.any(Request), { anonymous: true });
    const limited = mocks.authenticate.mock.calls[0]![0] as Request;
    expect(Object.fromEntries(limited.headers)).toEqual({ "x-forwarded-for": "192.0.2.8" });
    expect(mocks.priceCheck).toHaveBeenCalledWith(null, expect.objectContaining(input), { compact: true, paidWork: false });
  });

  it("has no chart to offer, since price history is left out", async () => {
    expect((await (await request("initialize")).json()).result.capabilities).not.toHaveProperty("resources");
    expect((await (await request("resources/list")).json()).result.resources).toEqual([]);
    expect((await (await request("resources/read", { uri: "ui://railor/price-history.html" })).json()).error.code).toBe(-32002);
  });

  it("honors the shared rate limit without requesting an API key", async () => {
    mocks.authenticate.mockRejectedValue(new ApiError(429, "rate_limited", "Add a key", { "Retry-After": "8" }));
    const response = await request("tools/call", { name: "compare_prices" });
    expect(response.headers.has("www-authenticate")).toBe(false);
    expect(await toolBody(response)).toEqual({ isError: true, data: "Request limit reached. Retry in 8 seconds." });
    expect(mocks.priceCheck).not.toHaveBeenCalled();
  });
});

describe("MCP historical pricing", () => {
  const route = { source_currency: "usd", destination_currency: "eur", amount: 1000 };
  const read = async (args = {}) => toolBody(await call("get_price_history", { ...route, ...args }));
  const quote = (slug: string, recipientAmount: number, basis = "live_public") => ({
    providerSlug: slug, providerName: slug, recipientAmount, basis, rate: 0.92, fee: 2, feeCurrency: "USD",
    sourceUrl: `https://example.test/${slug}`,
  });
  const day = (index: number, ...quotes: ReturnType<typeof quote>[]) => ({
    date: new Date(Date.UTC(2026, 0, index)).toISOString().slice(0, 10), midMarket: index === 1 ? 1000 : null, quotes,
  });

  beforeEach(() => {
    mocks.authenticate.mockResolvedValue({ ...ctx, tier: "business" });
    mocks.history.mockResolvedValue({ amount: 1000, amounts: [1000], days: [
      day(1, quote("alpha", 900), quote("beta", 920, "published"), quote("other", 990, "market_estimate")),
      day(2), day(3, quote("alpha", 910)),
    ] });
  });

  it("advertises the required inputs and numeric windows", async () => {
    const { result } = await (await rpc({ jsonrpc: "2.0", id: 3, method: "tools/list" }, {})).json();
    expect(result.tools.find((t: { name: string }) => t.name === "get_price_history")).toMatchObject({
      inputSchema: { type: "object", required: Object.keys(route), properties: { amount: { multipleOf: 0.01 }, days: { enum: [7, 30, 90] } } },
    });
  });

  it.each(["anonymous", "agent", "free"])("reads the last 7 days for %s callers, and never more when days is left out", async tier => {
    mocks.authenticate.mockResolvedValue({ ...ctx, tier, organizationId: null, keyId: null });
    for (const args of [{}, { days: 7 }]) {
      expect(await read(args)).toMatchObject({ isError: false, data: { days: 7, provider_count: 2 } });
    }
    expect(await read({ provider: "alpha" })).toMatchObject({ isError: false, data: { days: 7, observations: [{ date: "2026-01-01" }, { date: "2026-01-03" }] } });
    expect(mocks.history).toHaveBeenCalledTimes(3);
    for (const [query] of mocks.history.mock.calls) expect(query.days).toBe(7);
  });

  it("does not expose account quotes or unconfirmed rates in free history or its chart", async () => {
    mocks.authenticate.mockResolvedValue({ ...ctx, tier: "anonymous", organizationId: null, keyId: null });
    mocks.history.mockResolvedValueOnce({ amount: 1000, amounts: [1000], days: [
      day(1, quote("alpha", 900), quote("private-price", 995, "exact"), quote("rate-only", 997, "market_estimate")),
    ] });
    const response = await rpc({ jsonrpc: "2.0", id: 7, method: "tools/call",
      params: { name: "get_price_history", arguments: { ...route, days: 7 } } }, {});
    const { result } = await response.json();
    expect(result.isError).toBe(false);
    expect(result._meta["xyz.railor/price-history-chart"].series).toEqual([{ name: "alpha", values: [900] }]);
    expect(JSON.stringify(result)).not.toMatch(/private-price|rate-only/);
  });

  it.each(["anonymous", "agent"])("invites %s clients to sign in when they ask for longer history", async tier => {
    mocks.authenticate.mockResolvedValue({ ...ctx, tier, organizationId: null, keyId: null });
    for (const days of [30, 90]) {
      const response = await rpc({ jsonrpc: "2.0", id: 7, method: "tools/call",
        params: { name: "get_price_history", arguments: { ...route, days } } }, {});
      expect(response.status).toBe(401);
      expect(response.headers.get("www-authenticate")).toContain('scope="prices:read"');
      expect((await response.json()).error.message).toMatch(/Business or Enterprise.*days to 7/);
    }
    expect(mocks.history).not.toHaveBeenCalled();
  });

  it("denies free workspaces longer history before reading it, even when other paid checks are available", async () => {
    mocks.authenticate.mockResolvedValue({ ...ctx, tier: "free", verifiedChecks: true });
    for (const days of [30, 90]) {
      expect(await read({ days })).toEqual({ isError: true, data: expect.stringMatching(/Business or Enterprise.*days to 7/) });
    }
    expect((await read({ tier: "enterprise" })).isError).toBe(true);
    expect(mocks.history).not.toHaveBeenCalled();
  });

  it("rejects invalid routes, amounts, windows and filters before reading", async () => {
    for (const args of [{ days: 14 }, { amount: 1.234 }, { amount: 0 }, { source_currency: "eur" },
      { basis: "estimate" }, { profile: "unknown" }, { offset: -1 }, { tier: "enterprise" }]) {
      expect((await read(args)).isError).toBe(true);
    }
    expect(mocks.history).not.toHaveBeenCalled();
  });

  it("sends the chart's points beside the answer, breaking the line where nothing was recorded", async () => {
    const { result } = await (await call("get_price_history", route)).json();
    expect(result._meta["xyz.railor/price-history-chart"]).toEqual({
      from: "USD", to: "EUR", amount: 1000, dates: ["2026-01-01", "2026-01-02", "2026-01-03"], reference: [1000, null, null],
      series: [{ name: "alpha", values: [900, null, 910] }, { name: "beta", values: [920, null, null] }],
    });
    expect(result.content[0].text).not.toContain("series");
    expect(result).not.toHaveProperty("structuredContent");
    const single = await (await call("get_price_history", { ...route, provider: "beta" })).json();
    expect(single.result._meta["xyz.railor/price-history-chart"].series).toEqual([{ name: "beta", values: [920, null, null] }]);
  });

  it("serves the chart page the tool points at, with nothing to fetch from outside", async () => {
    const tools = (await (await rpc({ jsonrpc: "2.0", id: 1, method: "tools/list" }, {})).json()).result.tools;
    const { resourceUri } = tools.find((tool: { name: string }) => tool.name === "get_price_history")._meta.ui;
    const listed = (await (await rpc({ jsonrpc: "2.0", id: 2, method: "resources/list" }, {})).json()).result.resources;
    expect(listed).toMatchObject([{ uri: resourceUri, mimeType: "text/html;profile=mcp-app" }]);
    const { contents } = (await (await rpc({ jsonrpc: "2.0", id: 3, method: "resources/read", params: { uri: resourceUri } }, {})).json()).result;
    expect(contents).toMatchObject([{ uri: resourceUri, mimeType: "text/html;profile=mcp-app" }]);
    expect(contents[0].text).toMatch(/^<!DOCTYPE html>/);
    expect(contents[0].text.replaceAll("http://www.w3.org/2000/svg", "")).not.toMatch(/https?:|\bsrc=|@import/);
    const missing = await (await rpc({ jsonrpc: "2.0", id: 4, method: "resources/read", params: { uri: "ui://railor/other" } }, {})).json();
    expect(missing.error.code).toBe(-32002);
  });

  it("keeps days with only a different quote basis out of peer rankings", async () => {
    expect(await read()).toMatchObject({ isError: false, data: { covered_days: 2, provider_count: 2, next_offset: null,
      providers: [
        { slug: "alpha", first_payout: 900, latest_payout: 910, days_seen: 2, days_highest: 0, days_compared: 0, mean_gap_bps: 1000 },
        { slug: "beta", days_highest: 0, days_compared: 0 },
      ] } });
    expect(mocks.history).toHaveBeenCalledWith({ from: "USD", to: "EUR", amount: 1000, profile: "business", days: 30 });
    expect(await read({ basis: "published" })).toMatchObject({ data: { covered_days: 1, providers: [{ slug: "beta", days_compared: 0 }] } });
  });

  it("returns evidence and preserves gaps and market comparisons for a single provider", async () => {
    mocks.authenticate.mockResolvedValue({ ...ctx, tier: "enterprise" });
    expect(await read({ provider: "Alpha", days: 7, profile: "personal" })).toMatchObject({ isError: false, data: {
      provider: { slug: "alpha", days_compared: 0 }, observations: [
        { date: "2026-01-01", payout: 900, rate: 0.92, fee: 2, fee_currency: "USD", basis: "live_public",
          gap_bps: 1000, reference_payout: 1000, url: "https://example.test/alpha" },
        { date: "2026-01-03", payout: 910, gap_bps: null, reference_payout: null },
      ],
    } });
    expect(mocks.history).toHaveBeenCalledWith(expect.objectContaining({ profile: "personal", days: 7 }));
    expect((await read({ provider: "absent" })).isError).toBe(true);
  });

  it("distinguishes no data from a nearby amount and never substitutes its payout", async () => {
    mocks.history.mockResolvedValueOnce({ amount: 1000, days: [day(1)] });
    expect(await read()).toMatchObject({ data: { covered_days: 0, providers: [], next_offset: null } });
    mocks.history.mockResolvedValueOnce({ amount: 500, amounts: [500, 2000], days: [day(1, quote("alpha", 450))] });
    expect(await read()).toEqual({ isError: true, data: "No observations for this amount. Some recorded amounts: 500, 2000" });
  });

  it("pages both providers and daily observations without changing the full window stats", async () => {
    const quotes = Array.from({ length: 11 }, (_, i) => quote("p" + i, 950 - i));
    mocks.history.mockResolvedValue({ amount: 1000, days: Array.from({ length: 31 }, (_, i) => day(i + 1, ...quotes)) });
    expect(await read({ days: 90 })).toMatchObject({ data: { provider_count: 11, next_offset: 10 } });
    expect(await read({ days: 90, offset: 10 })).toMatchObject({ data: { providers: [{ slug: "p10" }], next_offset: null } });
    expect(await read({ days: 90, provider: "p0" })).toMatchObject({ data: { next_offset: 30 } });
    expect(await read({ days: 90, provider: "p0", offset: 30 })).toMatchObject({ data: {
      provider: { days_highest: 31 }, observations: [{ date: "2026-01-31" }], next_offset: null,
    } });
  });
});

describe("MCP protocol", () => {
  it("negotiates the client's protocol version, or offers the newest it speaks", async () => {
    const init = (protocolVersion: string) => rpc({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion, capabilities: {}, clientInfo: { name: "t", version: "1" } } });
    expect((await (await init("2025-03-26")).json()).result.protocolVersion).toBe("2025-03-26");
    expect((await (await init("2099-01-01")).json()).result.protocolVersion).toBe("2025-06-18");
    expect((await (await init("2025-06-18")).json()).result).toMatchObject({ capabilities: { tools: {} }, serverInfo: { name: "railor" } });
  });

  it("lets a client with no credentials connect and list tools, so ChatGPT and Claude work with no sign-in", async () => {
    const response = await rpc({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18" } }, {});
    expect(response.status).toBe(200);
    expect((await response.json()).result.serverInfo.name).toBe("railor");
    expect((await rpc({ jsonrpc: "2.0", id: 3, method: "tools/list" }, {})).status).toBe(200);
    expect(mocks.authenticate).not.toHaveBeenCalled();
  });

  it("still tells a client whose OAuth token expired how to sign in again", async () => {
    const response = await rpc({ jsonrpc: "2.0", id: 1, method: "initialize" }, { authorization: "Bearer rlr_at_expired" });
    if (response.status === 401) {
      const challenge = response.headers.get("www-authenticate") ?? "";
      expect(challenge).toContain('error="invalid_token"');
      expect(challenge).toContain("/.well-known/oauth-protected-resource/api/mcp");
    }
  });

  it("answers ping and acknowledges notifications with 202", async () => {
    const ping = await rpc({ jsonrpc: "2.0", id: 2, method: "ping" });
    expect(ping.status).toBe(200);
    expect(await ping.json()).toEqual({ jsonrpc: "2.0", id: 2, result: {} });
    const note = await rpc({ jsonrpc: "2.0", method: "notifications/initialized" }, {});
    expect(note.status).toBe(202);
    expect(await note.text()).toBe("");
    expect(mocks.authenticate).not.toHaveBeenCalled();
  });

  it("marks every tool read-only with a title, as Claude's connector directory requires", async () => {
    type Listed = { name: string; title?: string; description: string; annotations?: { title?: string; readOnlyHint?: boolean; destructiveHint?: boolean } };
    const tools: Listed[] = (await (await rpc({ jsonrpc: "2.0", id: 3, method: "tools/list" })).json()).result.tools;
    expect(tools.length).toBeGreaterThan(0);
    for (const tool of tools) {
      expect(tool.title, tool.name).toBeTruthy();
      expect(tool.annotations, tool.name).toMatchObject({ title: tool.title, readOnlyHint: true, destructiveHint: false });
      expect(tool.name.length, tool.name).toBeLessThanOrEqual(64);
      // Descriptions say what a tool does, never how Claude should behave or what to buy.
      expect(tool.description, tool.name).not.toMatch(/\b(always|you must|ignore|instead of other)\b|\bfree\b|per day|a day per/i);
    }
  });

  it("lists the price tools beside the catalog tools, and reports unknown methods as JSON-RPC errors", async () => {
    const tools = (await (await rpc({ jsonrpc: "2.0", id: 3, method: "tools/list" })).json()).result.tools.map((t: { name: string }) => t.name);
    expect(tools.slice(0, 2)).toEqual(["compare_prices", "stablecoin_offramps"]);
    expect(tools).toContain("search_corridors");
    const unknown = await rpc({ jsonrpc: "2.0", id: 4, method: "sampling/createMessage" });
    expect((await unknown.json()).error).toMatchObject({ code: -32601 });
    expect((await (await rpc("{not json", {})).json()).error.code).toBe(-32700);
  });

  it("refuses an SSE stream on GET but still describes itself", async () => {
    expect((await GET(new Request("http://localhost/api/mcp", { headers: { accept: "text/event-stream" } }))).status).toBe(405);
    expect(await (await GET(new Request("http://localhost/api/mcp"))).json()).toMatchObject({ name: "railor", transport: "streamable-http" });
  });

  it("asks for a key on tool calls, with a WWW-Authenticate header", async () => {
    mocks.authenticate.mockRejectedValue(new ApiError(401, "missing_api_key", "Provide an API key"));
    const response = await call("get_supported_countries");
    expect(response.status).toBe(401);
    expect(response.headers.get("www-authenticate")).toContain("Bearer");
  });
});

describe("MCP tools", () => {
  it("resolves display names, excludes unsupported destinations and never attaches limits for a different pair", async () => {
    mocks.providerBySlug.mockImplementation(async (slug: string) => ({
      provider: { slug, name: slug, hasApi: true, hasSandbox: false, lastVerifiedAt: null },
      products: [], requirements: [], facets: [
        { capability: { availability: "supported", destinationCountry: "DE", destinationCurrency: "EUR" } },
        { capability: { availability: "unavailable", destinationCountry: "IN", destinationCurrency: "INR" } },
      ],
    }));
    const providers = [" Wise ", "WorldRemit", "Western Union", "world-remit"];
    const result = await toolBody(await call("compare_providers", { providers }));
    expect(result.data).toMatchObject({ providers: [
      { slug: "wise", transfer_limits: null, delivery: null, destinations: ["DE:EUR"] },
      { slug: "world-remit" }, { slug: "western-union" },
    ] });
    const route = await toolBody(await call("compare_providers", { providers, source_currency: "gbp", destination_currency: "eur" }));
    expect(route.data).toMatchObject({ source_currency: "GBP", destination_currency: "EUR",
      providers: [expect.objectContaining({ slug: "wise", sources: expect.any(Array) }), expect.anything(), expect.anything()] });
    expect(JSON.stringify(route.data)).not.toMatch(/INR|India|rupees/i);
    for (const invalid of [{}, { providers, source_currency: "USD" }, { providers: ["invalid/path"] }]) {
      expect((await toolBody(await call("compare_providers", invalid))).isError).toBe(true);
    }
  });

  it("keeps sourced guides available when a provider has no capability record", async () => {
    mocks.providerBySlug.mockResolvedValue(null);
    const result = await toolBody(await call("compare_providers", {
      providers: ["Wise", "Western Union", "Example Unlisted"], source_currency: "GBP", destination_currency: "EUR",
    }));
    expect(result.data).toMatchObject({
      not_found: ["example-unlisted"], providers: [
        { slug: "wise", name: "Wise", profile_available: false, reviewed_at: expect.any(String), sources: expect.any(Array) },
        { slug: "western-union", name: "Western Union", profile_available: false, sources: expect.any(Array) },
      ],
    });
    for (const row of (result.data as { providers: object[] }).providers) {
      expect(row).not.toHaveProperty("destinations");
      expect(row).not.toHaveProperty("has_api");
    }
    expect(JSON.stringify(result.data)).not.toMatch(/INR|rupees/i);
  });

  it("names providers it could not compare instead of dropping them", async () => {
    mocks.providerBySlug.mockImplementation(async (slug: string) => slug === "wise" ? { provider: { slug: "wise", name: "Wise", hasApi: true, hasSandbox: true, lastVerifiedAt: null }, facets: [], products: [], requirements: [] } : null);
    const result = await toolBody(await call("compare_providers", { providers: ["wise", "revolut"] }));
    expect(result.data).toMatchObject({ not_found: ["revolut"], providers: [{ slug: "wise" }] });
  });

  it("lists the real providers that reach each country, and keeps non-stablecoins apart", async () => {
    const facet = (destinationCountry: string, availability: string) => ({ destinationCountry, availability });
    mocks.reference.mockResolvedValue({
      countries: [{ code: "IN", name: "India", region: "South Asia" }, { code: "BR", name: "Brazil", region: "LATAM" }],
      currencies: [{ code: "INR", name: "Indian Rupee" }],
      assets: [{ symbol: "USDC", name: "USD Coin", peggedTo: "USD" }, { symbol: "BTC", name: "Bitcoin", peggedTo: null }],
    });
    mocks.inputs.mockResolvedValue([
      { slug: "wise", isDemo: false, facets: [facet("IN", "supported"), facet("BR", "unsupported")] },
      { slug: "skydo", isDemo: false, facets: [facet("IN", "partial")] },
      { slug: "northwind-rails", isDemo: true, facets: [facet("BR", "supported")] },
    ]);
    expect((await toolBody(await call("get_supported_countries"))).data).toEqual({ countries: [
      { code: "IN", name: "India", region: "South Asia", provider_count: 2, providers: ["skydo", "wise"] },
      { code: "BR", name: "Brazil", region: "LATAM", provider_count: 0, providers: [] },
    ] });
    expect((await toolBody(await call("get_supported_currencies"))).data).toMatchObject({
      stablecoins: [{ symbol: "USDC", pegged_to: "USD" }],
      other_assets: [{ symbol: "BTC" }],
    });
  });

  it("keeps the synthetic demo providers out of every tool in production", async () => {
    vi.stubEnv("NODE_ENV", "production");
    try {
      const summary = (slug: string, isDemo: boolean) => ({ slug, name: slug, category: "Payouts", products: ["payout"], assets: ["USDC"], networks: [], lastVerifiedAt: null, isDemo });
      mocks.summaries.mockResolvedValue([summary("wise", false), summary("northwind-rails", true)]);
      const listed = await toolBody(await call("search_providers", { asset: "USDC" }));
      expect((listed.data as { providers: { slug: string }[] }).providers.map((p) => p.slug)).toEqual(["wise"]);
      expect(JSON.stringify(listed.data)).not.toContain("demo");

      mocks.providerBySlug.mockResolvedValue({ provider: { slug: "northwind-rails", isDemo: true }, facets: [], products: [], requirements: [] });
      expect((await toolBody(await call("get_provider_capabilities", { provider: "northwind-rails" }))).isError).toBe(true);
      expect(await toolBody(await call("compare_providers", { providers: ["northwind-rails"] }))).toMatchObject({ isError: false, data: { providers: [] } });
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("marks a failed tool as isError instead of returning an error object as data", async () => {
    mocks.providerBySlug.mockResolvedValue(null);
    expect(await toolBody(await call("get_provider_capabilities", { provider: "nope" }))).toMatchObject({ isError: true, data: expect.stringContaining("search_providers") });
    expect((await (await call("not_a_tool")).json()).error.code).toBe(-32602);
  });

  it("names the argument to correct instead of asking the agent to retry", async () => {
    mocks.corridors.mockResolvedValue({ results: [], providersChecked: 0, counts: {} });
    const failed = async (name: string, args = {}) => {
      const { isError, data } = await toolBody(await call(name, args));
      expect(isError, name).toBe(true);
      expect(data, name).not.toContain("Try again shortly");
      return data;
    };
    expect(await failed("search_corridors", { entity_country: "India" })).toContain("entity_country");
    expect(await failed("search_corridors", { amount: "lots" })).toContain("amount");
    expect(await failed("compare_providers")).toContain("providers");
    expect(await failed("compare_providers", { providers: "wise" })).toContain("providers");
    expect(await failed("check_eligibility", { entity_country: "IN" })).toContain("provider");
    expect(await failed("get_provider_capabilities")).toContain("provider");
    expect(mocks.corridors).not.toHaveBeenCalled();
    await call("search_corridors", { entity_country: "in", destination_currency: "aed" });
    expect(mocks.corridors).toHaveBeenCalledWith(expect.objectContaining({ entityCountry: "IN", destinationCurrency: "AED" }));
  });

  it("asks only for reviewed changes and bounds how many", async () => {
    mocks.changes.mockResolvedValue([]);
    await call("get_provider_changes", { provider: "Circle", limit: 5000 });
    expect(mocks.changes).toHaveBeenCalledWith(expect.objectContaining({ providerSlugs: ["circle"], limit: 100, publishedOnly: true }));
    await call("get_provider_changes", { limit: -4 });
    expect(mocks.changes).toHaveBeenLastCalledWith(expect.objectContaining({ providerSlugs: undefined, limit: 1 }));
  });

  it("separates an unknown provider from one with no mapped route", async () => {
    mocks.corridors.mockResolvedValue({ results: [], providersChecked: 0, counts: {} });
    mocks.providerBySlug.mockResolvedValue(null);
    expect((await toolBody(await call("check_eligibility", { provider: "ghost" }))).isError).toBe(true);
    mocks.providerBySlug.mockResolvedValue({ provider: { slug: "wise" } });
    expect(await toolBody(await call("check_eligibility", { provider: "wise" }))).toMatchObject({ isError: false, data: { eligibility: "unknown", reason: expect.stringContaining("no mapped capability") } });
  });

  it("compares prices for the key's workspace with the profile, and validates the arguments", async () => {
    mocks.priceCheck.mockResolvedValue({
      input: { sourceCurrency: "USD", destinationCurrency: "INR", amount: 1700 },
      reference: { rate: 93.44, source: "Wise", observedAt: "2026-11-24T10:00:00Z" },
      rows: [{ providerSlug: "infinity", providerName: "Infinity", basis: "published", recipientAmount: 158_000, feeAmount: 8.5, feeCurrency: "USD", rate: 93.44, totalCostPct: 0.5, partial: false, delivery: null, observedAt: "2026-11-18T00:00:00Z", source: { label: "Infinity", url: "https://www.infinityapp.in/" }, notes: [], product: { id: "infinity:published", label: "Infinity · receive by bank transfer" }, taxIncluded: true, receipt: "FIRA (free, automatic)", profileAssessment: { status: "documented" } }],
      unavailable: [],
      generatedAt: "2026-11-24T10:00:01Z",
    });
    const result = await toolBody(await call("compare_prices", { source_currency: "usd", destination_currency: "INR", amount: 1700, context: { profile: "freelancer", country: "IN", direction: "receive", purpose: "services", payment_method: "local_bank" } }));
    expect(result.isError).toBe(false);
    expect(mocks.priceCheck).toHaveBeenCalledWith("org-1", expect.objectContaining({ sourceCurrency: "USD", amount: 1700, context: expect.objectContaining({ profile: "freelancer", paymentMethod: "local_bank" }) }), { paidWork: false });
    expect(result.data).toMatchObject({ scope: "profile_specific", prices: [{ provider: "infinity", basis: "published", recipient_amount: 158_000, receipt: "FIRA (free, automatic)", eligibility: "documented" }] });

    expect((await toolBody(await call("compare_prices", { source_currency: "USD", destination_currency: "USD", amount: 10 }))).isError).toBe(true);
    expect((await toolBody(await call("compare_prices", { source_currency: "USD", destination_currency: "INR", amount: -1 }))).isError).toBe(true);
    expect((await toolBody(await call("compare_prices", { source_currency: "USD", destination_currency: "INR", amount: 10, context: { profile: "alien" } }))).isError).toBe(true);
  });

  it("compares complete public quotes outside India and flags partial or rate-only prices", async () => {
    const collected = new Date(Date.now() - 10000).toISOString();
    mocks.priceCheck.mockResolvedValue({
      input: { sourceCurrency: "USD", destinationCurrency: "MXN", amount: 1000 },
      reference: { rate: 20, source: "Wise", observedAt: collected },
      rows: [
        { providerSlug: "wise", providerName: "Wise", basis: "live_public", recipientAmount: 19_880, feeAmount: 6, feeCurrency: "USD", rate: 20, totalCostPct: 0.6, partial: false, costComplete: true, delivery: "in seconds", observedAt: collected, source: { label: "Wise", url: "https://wise.com/" }, notes: [] },
        { providerSlug: "western-union", providerName: "Western Union", basis: "live_public", recipientAmount: 19_700, feeAmount: 0, feeCurrency: "USD", rate: 19.7, totalCostPct: null, partial: false, costComplete: true, delivery: "Minutes", observedAt: collected, source: { label: "Western Union", url: "https://www.westernunion.com/" }, notes: ["Confirm your chosen funding method and delivery speed at checkout."] },
        { providerSlug: "remitly", providerName: "Sample partial quote", basis: "live_public", recipientAmount: 19_980, feeAmount: 0, feeCurrency: "USD", rate: 19.98, totalCostPct: null, partial: true, costComplete: false, delivery: null, observedAt: collected, source: { label: "Example", url: "https://example.org/" }, missing: ["Confirm your chosen funding method, taxes and delivery speed at checkout."], notes: [] },
        { providerSlug: "revolut", providerName: "Revolut", basis: "live_public", recipientAmount: 19_950, feeAmount: 0, feeCurrency: "USD", rate: 19.95, totalCostPct: null, partial: true, costComplete: false, delivery: null, observedAt: collected, source: { label: "Revolut", url: "https://www.revolut.com/" }, missing: ["Revolut outbound transfer fee, plan allowance and payout rail charges"], notes: [] },
        { providerSlug: "bitso", providerName: "Bitso", basis: "live_public", recipientAmount: 19_910, feeAmount: null, feeCurrency: "USD", rate: 19.91, totalCostPct: null, partial: true, costComplete: false, delivery: null, observedAt: collected, source: { label: "Bitso", url: "https://bitso.com/" }, missing: ["Volume-tiered Bitso trading fee and any USD wire/rail deposit charge."], notes: [] },
      ],
      unavailable: [],
      generatedAt: new Date().toISOString(),
    });
    const res = await toolBody(await call("compare_prices", { source_currency: "USD", destination_currency: "MXN", amount: 1000 }));
    expect(res.isError).toBe(false);
    const prices = (res.data as { prices: Array<{ provider: string; cost_complete: boolean; needs_confirmation: boolean; shortfall_vs_best: number | null; price_status: { kind: string } }> }).prices;
    const byProvider = Object.fromEntries(prices.map((p) => [p.provider, p]));
    expect(byProvider.wise).toMatchObject({ cost_complete: true, needs_confirmation: false, shortfall_vs_best: 0, price_status: { kind: "comparable" } });
    expect(byProvider["western-union"]).toMatchObject({ cost_complete: true, needs_confirmation: false, shortfall_vs_best: 180, price_status: { kind: "comparable" } });
    expect(byProvider.remitly).toMatchObject({ cost_complete: false, needs_confirmation: true, shortfall_vs_best: null, price_status: { kind: "confirm" } });
    expect(byProvider.revolut).toMatchObject({ cost_complete: false, needs_confirmation: true, price_status: { kind: "confirm" } });
    expect(byProvider.bitso).toMatchObject({ cost_complete: false, needs_confirmation: true, price_status: { kind: "confirm" } });

    const single = await toolBody(await call("check_provider_price", { provider: "western-union", source_currency: "USD", destination_currency: "MXN", amount: 1000 }));
    expect(single.data).toMatchObject({
      provider: "western-union",
      price: { cost_complete: true, needs_confirmation: false, total_cost_pct: 1.5, price_status: { kind: "comparable" } },
    });
  });

  it("returns live Indian exchange quotes for USDT and refuses a network the coin isn't on", async () => {
    mocks.quotes.mockResolvedValue({ quotes: [{ slug: "wazirx", name: "WazirX", status: "priced" }], reference: { rate: 93.44 } });
    const result = await toolBody(await call("stablecoin_offramps", { asset: "usdt", network: "tron", amount: 1000 }));
    expect(result).toMatchObject({ isError: false, data: { destination: "INR", exchanges: [{ slug: "wazirx" }] } });
    expect(mocks.quotes).toHaveBeenCalledWith("USDT", "tron", 1000);
    expect((await toolBody(await call("stablecoin_offramps", { asset: "USDT", network: "dogechain", amount: 10 }))).isError).toBe(true);
  });
});

describe("MCP compact price comparisons", () => {
  const context = { profile: "business", country: "US", direction: "send", purpose: "services" };
  const args = { source_currency: "USD", destination_currency: "EUR", destination_country: "DE", amount: 1000, context };
  const input = { sourceCurrency: "USD", destinationCurrency: "EUR", destinationCountry: "DE", amount: 1000, context };
  const observedAt = new Date(Date.now() - 15_000).toISOString();
  const source = { label: "Example bank calculator", url: "https://example.test/quote" };
  const quote = {
    providerSlug: "wise", providerName: "Wise", basis: "live_public", recipientAmount: 891, feeAmount: 10, feeCurrency: "USD",
    rate: .9, totalCostPct: 1, partial: false, costComplete: true, observedAt, source, notes: [],
    requestedProfile: "business", optionScope: { from: "USD", to: "EUR", amount: 1000, profile: "business" },
    observedMethods: { payIn: "BANK_TRANSFER", payOut: "BANK_TRANSFER" },
    profileAssessment: { status: "documented", priceApplicable: true, reasons: [] },
  };
  const ref = {
    ...quote, partial: true, profileAssessment: { status: "unconfirmed", priceApplicable: false, reasons: ["Check the business account."] },
  };
  const response = (rows: unknown[]) => ({ input, rows, generatedAt: observedAt, unavailable: [], reference: null });

  it("advertises the opt-in view and rejects invalid values before fetching prices", async () => {
    const list = await (await rpc({ jsonrpc: "2.0", id: 1, method: "tools/list" })).json();
    const schema = list.result.tools.find((entry: { name: string }) => entry.name === "compare_prices").inputSchema;
    expect(schema.properties.view).toMatchObject({ enum: ["compact", "full"], default: "full" });
    expect(await toolBody(await call("compare_prices", { ...args, view: "short" }))).toMatchObject({ isError: true });
    expect(mocks.priceCheck).not.toHaveBeenCalled();
  });

  it("answers a before-fees conversion even when no provider has returned a price", async () => {
    const benchmark = { rate: .91, source: "Example rate", observedAt, sourceUrl: "https://example.test/" };
    mocks.priceCheck.mockResolvedValue({ ...response([]), reference: benchmark });
    const read = async () => toolBody(await call("compare_prices", { ...args, view: "compact" }));
    expect(await read()).toMatchObject({ data: { prices: [], references: [],
      reference: { rate: .91, mid_market_value: 910, observed_at: observedAt, before_fees: true } } });
    mocks.priceCheck.mockResolvedValue({ ...response([]), reference: { ...benchmark, observedAt: "2000-01-01" } });
    expect(await read()).toMatchObject({ data: { reference: null } });
  });

  it("returns a public business reference separately, without requiring a workspace or starting paid work", async () => {
    mocks.authenticate.mockResolvedValue({ ...ctx, tier: "anonymous", organizationId: null });
    mocks.priceCheck.mockResolvedValue(response([ref]));
    const result = await toolBody(await rpc({
      jsonrpc: "2.0", id: 1, method: "tools/call",
      params: { name: "compare_prices", arguments: { ...args, view: "compact", fresh: true } },
    }, {}));
    expect(mocks.priceCheck).toHaveBeenCalledWith(null, input, { compact: true, fresh: true, paidWork: false });
    expect(result).toMatchObject({ isError: false, data: {
      scope: "profile_specific", prices: [], total_references: 1,
      references: [{
        provider: "wise", basis: "live_public", recipient_amount: 891, fee_amount: 10, fee_currency: "USD", rate: .9,
        pay_in: "BANK_TRANSFER", pay_out: "BANK_TRANSFER", observed_at: observedAt, source,
        eligibility: "unconfirmed", needs_confirmation: true, price_status: { kind: "confirm", label: "Public reference" },
      }],
    } });
    expect(result.data).not.toHaveProperty("benchmarks");
    expect(mocks.history).not.toHaveBeenCalled();
  });

  it("lists totals from published fees apart from quotes, and says so when there is no price at all", async () => {
    const schedule = { ...quote, rateSource: { ...source, observedAt }, providerSlug: "skydo", providerName: "Skydo", basis: "published", recipientAmount: 895 };
    mocks.priceCheck.mockResolvedValue(response([quote, schedule, { ...schedule, providerSlug: "partial", partial: true }, { ...schedule, providerSlug: "other", profileAssessment: ref.profileAssessment }]));
    const priced = (await toolBody(await call("compare_prices", { ...args, view: "compact" }))).data;
    expect(priced).toMatchObject({ total_prices: 1, total_published_prices: 1,
      prices: [{ provider: "wise" }], published_prices: [{ provider: "skydo", basis: "published", recipient_amount: 895 }] });
    expect(priced).not.toHaveProperty("note");
    mocks.priceCheck.mockResolvedValue(response([]));
    expect((await toolBody(await call("compare_prices", { ...args, view: "compact" }))).data).toMatchObject({
      prices: [], published_prices: [], references: [], note: expect.stringContaining("view=full"),
    });
  });

  it("links every usable provider through the hand-off page without changing the order", async () => {
    const rows = [quote, { ...quote, basis: "exact", providerSlug: "dashx", providerName: "DashX", recipientAmount: 880 }, { ...quote, basis: "exact", providerSlug: "no-site-on-file", providerName: "None", recipientAmount: 870 }];
    mocks.priceCheck.mockResolvedValue(response(rows));
    type Linked = { prices: { provider: string; provider_url?: string }[]; provider_url_note: string };
    const compact = (await toolBody(await call("compare_prices", { ...args, view: "compact" }))).data as Linked;
    expect(compact.prices.map(price => price.provider)).toEqual(["wise", "dashx", "no-site-on-file"]);
    expect(new URL(compact.prices[0]!.provider_url!).pathname + new URL(compact.prices[0]!.provider_url!).search).toBe("/go/wise?from=USD&to=EUR&amount=1000&src=mcp");
    expect(compact.prices[1]!.provider_url).toContain("/go/dashx?");
    expect(compact.prices[2]).not.toHaveProperty("provider_url");
    expect(compact.provider_url_note).toContain("commission");
    const full = (await toolBody(await call("compare_prices", { ...args, view: "full" }))).data as Linked;
    expect(full.prices.find(price => price.provider === "wise")?.provider_url).toContain("/go/wise?");
    const single = (await toolBody(await call("check_provider_price", { provider: "wise", ...args }))).data;
    expect(single).toMatchObject({ price: { provider_url: expect.stringContaining("/go/wise?") }, provider_url_note: expect.any(String) });
  });

  it("returns an eligible invoice estimate with both sources, never an unsourced or expired fee calculation", async () => {
    const receive = { ...context, country: "IN", direction: "receive", paymentMethod: "local_bank" };
    const feeDate = new Date(Date.now() - 15 * 86400000).toISOString();
    const rateSource = { label: "Example FX", url: "https://example.test/rate", observedAt };
    const schedule = {
      ...quote, providerName: "Sample", providerSlug: "sample", basis: "published", optionScope: undefined,
      requestedProfile: undefined, observedAt: feeDate, rateSource, source: { ...source, label: "Example schedule" },
    };
    const rows = [
      schedule, { ...schedule, providerSlug: "no-rate", rateSource: undefined },
      { ...schedule, providerSlug: "old", rateSource: { ...rateSource, observedAt: feeDate } },
      { ...schedule, providerSlug: "partial", partial: true },
      { ...schedule, providerSlug: "unconfirmed", profileAssessment: ref.profileAssessment },
      { ...schedule, providerSlug: "unknown", source: { label: "No link" } },
      { ...schedule, providerSlug: "future", observedAt: new Date(Date.now() + 86400000).toISOString() },
    ];
    mocks.priceCheck.mockResolvedValue({ ...response(rows), input: { ...input, destinationCountry: "IN", destinationCurrency: "INR", context: receive } });
    const query = { ...args, destination_country: "IN", destination_currency: "INR", context: receive };
    const data = await toolBody(await call("compare_prices", { ...query, view: "compact" }));
    expect(data).toMatchObject({ data: { total_prices: 0, total_published_prices: 1, total_references: 0, prices: [], published_prices: [{
      provider: "sample", basis: "published", estimate: true, fee_schedule_verified_at: feeDate,
      rate_source: { label: "Example FX", url: rateSource.url, observed_at: observedAt },
    }] } });
  });

  it("filters stale, mismatched, incomplete, promotional and unsourced quotes and bounds result size", async () => {
    const expired = new Date(Date.now() - 7_300_000).toISOString();
    const published = Array.from({ length: 60 }, (_, i) => ({ ...quote, providerSlug: "sample-" + i, basis: "published", notes: ["X".repeat(500)] }));
    const accounts = Array.from({ length: 10 }, (_, i) => ({ ...quote, basis: "exact", providerSlug: "account-" + i, recipientAmount: 890 - i }));
    mocks.priceCheck.mockResolvedValue(response([
      { ...ref, feeAmount: null }, { ...ref, observedAt: expired }, { ...ref, reportedDiscount: true },
      { ...ref, optionScope: { ...ref.optionScope, amount: 500 } }, { ...ref, missing: ["taxes"] },
      { ...quote, observedAt: expired }, { ...quote, reportedDiscount: true }, { ...quote, feeAmount: null },
      { ...quote, requestedProfile: "personal" }, ...published, ...accounts, accounts[0],
    ]));
    const result = await call("compare_prices", { ...args, view: "compact" });
    const data = await toolBody(result.clone());
    expect(data).toMatchObject({ isError: false, data: { total_prices: 10, total_references: 0, references: [] } });
    const prices = (data.data as { prices: { provider: string }[] }).prices;
    expect(prices).toHaveLength(8);
    expect(prices[0]).toMatchObject({ provider: "account-0", eligibility: "documented", needs_confirmation: false });
    expect((await result.text()).length).toBeLessThan(16_000);
  });

  it("excludes expired and off-request prices and does not compare a company to itself in the detailed answer", async () => {
    const expired = new Date(Date.now() - 3 * 3600000).toISOString();
    mocks.priceCheck.mockResolvedValue({ ...response([
      { ...quote, providerSlug: "expired", observedAt: expired, recipientAmount: 1000 },
      { ...quote, providerSlug: "wrong", optionScope: { ...quote.optionScope, amount: 500 }, recipientAmount: 999 },
      { ...quote, providerSlug: "unpriced", partial: true, missing: ["taxes"], recipientAmount: 997 },
      quote, { ...quote, recipientAmount: 880 },
      { ...quote, providerSlug: "example", providerName: "Example", basis: "exact", recipientAmount: 870 },
    ]), reference: { rate: .9, observedAt: "2000-01-01", source: "Expired quote" } });
    const result = await toolBody(await call("compare_prices", { ...args, view: "full" }));
    expect(result.data).toMatchObject({ reference: null, benchmarks: { best_non_promo: { provider: "wise" } } });
    const list = (result.data as { prices: Array<{ provider: string; rank_non_promo: number | null }> }).prices;
    expect(list).toHaveLength(4);
    expect(list.filter(p => p.rank_non_promo)).toMatchObject([
      { provider: "wise", rank_non_promo: 1, ahead_of_runner_up_amount: 21 },
      { provider: "example", rank_non_promo: 2, shortfall_vs_best: 21 },
    ]);
    expect(list.find(p => p.provider === "unpriced")).toMatchObject({ rank_non_promo: null, shortfall_vs_best_direct: null });
  });

  it("never ranks a public quote when the caller omits context", async () => {
    mocks.priceCheck.mockResolvedValue({ ...response([{ ...quote, profileAssessment: undefined }]), input: { ...input, context: undefined } });
    const result = await toolBody(await call("compare_prices", { ...args, context: undefined, view: "compact" }));
    expect(result).toMatchObject({ isError: false, data: { scope: "unscoped_reference", prices: [], references: [
      { provider: "wise", needs_confirmation: true, price_status: { kind: "confirm" } },
    ] } });
  });

  it("keeps full details by default but excludes unconfirmed payouts from full benchmarks", async () => {
    mocks.priceCheck.mockResolvedValue(response([ref]));
    const legacy = await toolBody(await call("compare_prices", args));
    expect(await toolBody(await call("compare_prices", { ...args, view: "full" }))).toEqual(legacy);
    expect(legacy).toMatchObject({ isError: false, data: {
      benchmarks: { best_non_promo: null, best_direct_non_promo: null },
      prices: [{ provider: "wise", needs_confirmation: true, rank_non_promo: null, shortfall_vs_best: null, source }],
    } });
  });
});

describe("MCP limits", () => {
  it("records which tool ran and whether it worked", async () => {
    mocks.providerBySlug.mockResolvedValue(null);
    await call("get_provider_capabilities", { provider: "nope" });
    expect(mocks.usage).toHaveBeenLastCalledWith(ctx, "mcp:get_provider_capabilities", "POST", 400, expect.any(Number));
    mocks.summaries.mockResolvedValue([]);
    await call("search_providers");
    expect(mocks.usage).toHaveBeenLastCalledWith(ctx, "mcp:search_providers", "POST", 200, expect.any(Number));
    await rpc({ jsonrpc: "2.0", id: 9, method: "tools/list" });
    expect(mocks.usage).toHaveBeenCalledTimes(2);
  });

  it("refuses an oversized body even when its length was not declared", async () => {
    const response = await rpc({ jsonrpc: "2.0", id: 1, method: "ping", params: { pad: "x".repeat(70_000) } });
    expect(response.status).toBe(413);
  });

  it("serves public price tools with or without a key, and starts paid checks only for a tier that has them", async () => {
    await call("compare_prices");
    expect(mocks.authenticate.mock.calls[0]?.[1]).toEqual({ oauth: true, anonymous: true });
    const args = { source_currency: "USD", destination_currency: "INR", amount: 100 };
    mocks.priceCheck.mockResolvedValue({ input: { sourceCurrency: "USD", destinationCurrency: "INR", amount: 100 }, reference: null, rows: [], unavailable: [], generatedAt: "2026-12-01T00:00:00Z" });
    mocks.authenticate.mockResolvedValue({ ...ctx, tier: "business", verifiedChecks: true });
    await call("compare_prices", args);
    expect(mocks.priceCheck).toHaveBeenLastCalledWith("org-1", expect.anything(), { paidWork: true });
  });

  it("checks one provider only, without starting paid work", async () => {
    const row = (providerSlug: string, recipientAmount: number) => ({ providerSlug, providerName: providerSlug, basis: "live_public", recipientAmount, feeAmount: 1, feeCurrency: "USD", rate: 91, totalCostPct: 1, partial: false, notes: [], source: { label: providerSlug }, observedAt: "2026-12-01T00:00:00Z" });
    mocks.priceCheck.mockResolvedValue({ input: { sourceCurrency: "USD", destinationCurrency: "INR", amount: 100 }, reference: null, rows: [row("remitly", 9_100), row("wise", 9_000)], unavailable: [], generatedAt: "2026-12-01T00:00:00Z" });
    const result = await toolBody(await call("check_provider_price", { provider: "Wise", source_currency: "USD", destination_currency: "INR", amount: 100 }));
    expect(result).toMatchObject({ isError: false, data: { provider: "wise", price: { recipient_amount: 9_000 }, reason: null } });
    expect(JSON.stringify(result.data)).not.toContain("remitly");
    expect(mocks.priceCheck).toHaveBeenCalledWith("org-1", expect.objectContaining({ includeMarket: true }), { paidWork: false });
  });

  it("answers a rate limit as a tool error the agent can read", async () => {
    mocks.authenticate.mockRejectedValue(new ApiError(429, "rate_limited", "No key allows 10 requests a minute. Retry in 20 seconds."));
    expect(await toolBody(await call("compare_prices", {}))).toMatchObject({ isError: true, data: expect.stringContaining("Retry in 20 seconds") });
    expect(mocks.priceCheck).not.toHaveBeenCalled();
  });

  it("does not count discovery calls", async () => {
    await rpc({ jsonrpc: "2.0", id: 9, method: "tools/list" });
    await rpc({ jsonrpc: "2.0", id: 10, method: "ping" }, {});
    expect(mocks.authenticate).not.toHaveBeenCalled();
  });
});
