import { beforeEach, describe, expect, it, vi } from "vitest";
import type { PriceCheckInput } from "@railor/core";

const claim = { key: "k", kind: "corridor", providerSlug: "wise", providerName: "Wise", domain: "wise.com", statement: "s" };
const empty = { results: [], pending: new Set<string>(), configured: true, paused: false };
const mocks = vi.hoisted(() => ({ start: vi.fn(), saved: vi.fn() }));

vi.mock("server-only", () => ({}));
vi.mock("next/server", () => ({ after: vi.fn() }));
vi.mock("@railor/core", () => ({
  PAYOUT_ADAPTERS: {},
  CustomerContext: {},
  calculatorSlugsFor: () => [],
  getAdapter: () => undefined,
  priceWebChecks: mocks.start,
  savedWebChecks: mocks.saved,
  waitForWebChecks: async () => undefined,
  feePageChecks: async () => new Map(),
  comparePrices: async (input: PriceCheckInput, deps: { webChecks: (claims: unknown[]) => Promise<unknown> }) => {
    await deps.webChecks([claim]);
    return { input, rows: [], unavailable: [] };
  },
}));
vi.mock("@railor/database", () => ({
  evidence: {}, fees: {}, providerConnections: {}, providers: {},
  getDb: async () => ({ select: () => ({ from: () => ({ where: async () => [] }) }) }),
}));
vi.mock("./quote-history", () => ({ promotionsFor: async () => [], recordPriceCheck: async () => undefined }));
vi.mock("./connections", () => ({ getConnectionCredentials: async () => null }));
vi.mock("./reference", () => ({ getIntentOptions: async () => ({ currencies: [], currencyByCountry: {} }) }));
vi.mock("./platform-pricing", () => ({ getPlatformQuoteChecks: async () => [] }));
vi.mock("./provider-market", () => ({ providerMarketCoverage: () => ({ providers: [] }) }));
vi.mock("./market-pricing-evidence", () => ({ attachMarketPricingEvidence: (coverage: unknown) => coverage }));
vi.mock("./public-quote-observations", () => ({
  observationRequestKey: (request: PriceCheckInput) => JSON.stringify(request),
  loadPublicQuoteObservations: async () => [], savePublicQuoteObservation: async () => undefined, warmProviderCalculators: async () => undefined,
}));
vi.mock("./price-destination", () => ({ priceDestination: () => "IN" }));
vi.mock("./price-display", () => ({ providerIdentity: (slug: string) => slug }));
vi.mock("./money2india-evidence", () => ({ money2IndiaEvidence: async () => [] }));

const { runPriceCheck } = await import("./pricing");
const input = { sourceCurrency: "USD", destinationCurrency: "INR", amount: 1000 } as PriceCheckInput;

describe("who starts a paid web check", () => {
  beforeEach(() => {
    mocks.start.mockReset().mockResolvedValue(empty);
    mocks.saved.mockReset().mockResolvedValue(empty);
  });

  it("shows only saved results without a workspace", async () => {
    await runPriceCheck(null, input);
    expect(mocks.saved).toHaveBeenCalledWith([claim]);
    expect(mocks.start).not.toHaveBeenCalled();
  });

  it("starts missing checks for a signed-in workspace", async () => {
    await runPriceCheck("org-1", input);
    expect(mocks.start).toHaveBeenCalledWith([claim]);
    expect(mocks.saved).not.toHaveBeenCalled();
  });
});
