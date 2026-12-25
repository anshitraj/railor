import { beforeEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ charge: vi.fn(), prices: vi.fn(), run: vi.fn(), configured: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("../../../lib/auth", () => ({ getSession: async () => ({ organization: { id: "workspace" }, user: { id: "member" } }) }));
vi.mock("../../../lib/rate-limit", () => ({ consumeLimit: async () => true }));
vi.mock("../../../lib/wallet", () => ({ chargeAgentAnswer: mocks.charge }));
vi.mock("../../../lib/agent/gemini", () => ({ geminiConfigured: mocks.configured }));
vi.mock("../../../lib/agent/engine", () => ({ runAgent: mocks.run }));
vi.mock("../../../lib/pricing", () => ({
  parsePriceQuery: (args: { amount: string }) => ({ ...args, amount: Number(args.amount) }),
  runPriceCheck: mocks.prices,
}));
vi.mock("../../../lib/agent/memory-store", () => ({}));
vi.mock("../../../lib/emails/metabolic-report", () => ({}));
vi.mock("../../../lib/sunday-access", () => ({}));
vi.mock("../../../lib/mail", () => ({}));
const { POST } = await import("./route");
const ask = (question: string, approvedCredits?: number) => POST(new Request("https://example.test/api/agent", {
  method: "POST", body: JSON.stringify({ question, approvedCredits }),
}));
beforeEach(() => {
  vi.clearAllMocks();
  mocks.prices.mockResolvedValue({ reference: { rate: 80, observedAt: new Date().toISOString(), source: "Example" }, rows: [] });
});
it("answers comparisons free without a model or a wallet", async () => {
  const response = await ask("Compare providers for 100 USD to INR");
  expect(await response.text()).toContain("8,000 INR");
  expect(mocks.prices).toHaveBeenCalledWith(null, expect.objectContaining({ amount: 100 }), { paidWork: false, compact: true });
  expect(mocks.configured).not.toHaveBeenCalled();
  expect(mocks.charge).not.toHaveBeenCalled();
  expect(mocks.run).not.toHaveBeenCalled();
});
it("never falls through to research and requires the exact research price", async () => {
  expect(await (await ask("Can you help me?", 0)).text()).toContain("No credits");
  expect((await ask("Can you help me?", 10)).status).toBe(409);
  expect(mocks.charge).not.toHaveBeenCalled();
  mocks.configured.mockReturnValue(true);
  mocks.charge.mockResolvedValue({ ok: false, balanceCents: 0 });
  expect((await ask("Research this", 29)).status).toBe(402);
  expect(mocks.charge).toHaveBeenCalledWith("workspace", "member", expect.any(String), "metabolic");
});
