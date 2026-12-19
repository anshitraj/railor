import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import PublicPricesPage from "./page";

const { session, prices, redirect } = vi.hoisted(() => ({
  session: vi.fn(),
  prices: vi.fn(),
  redirect: vi.fn((path: string) => { throw new Error("redirect " + path); }),
}));

vi.mock("next/navigation", () => ({ redirect }));
vi.mock("../../../lib/auth", () => ({ getSession: session }));
vi.mock("../../../lib/pricing", () => ({ startPricePage: prices }));
vi.mock("../../../lib/ip-country", () => ({ detectRequestCountry: () => "GB" }));
vi.mock("../../../lib/seo", () => ({ pageMetadata: () => ({}) }));
vi.mock("../../../lib/seo-schema", () => ({ webPageJsonLd: vi.fn(), breadcrumbJsonLd: vi.fn() }));
vi.mock("../../../lib/coverage-counts", () => ({ COUNTRY_PAGE_COUNT: 10 }));
vi.mock("../../../components/seo/json-ld", () => ({ JsonLd: () => null }));
vi.mock("../../../components/app/price-panels", () => ({ PriceCheckHeader: () => null, PriceHelpLinks: () => null }));
vi.mock("../../../components/app/swap-quote", () => ({ SwapQuote: () => null }));
vi.mock("../../../components/price/price-modes", () => ({
  StablecoinQuote: ({ locked }: { locked: boolean }) => locked ? "locked" : "unlocked",
  GatewayCompare: ({ country }: { country: string }) => "gateway calculator " + country,
}));
vi.mock("../../../components/price/price-workspace", () => ({ PriceWorkspace: () => null }));
vi.mock("../../../lib/stablecoin-routes", () => ({ stablecoinInitial: vi.fn() }));

describe("Prices navigation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    session.mockResolvedValue({ organization: { id: "test-workspace" } });
  });

  it("opens the sidebar workspace for a signed-in visitor without running a public quote", async () => {
    await expect(PublicPricesPage({ searchParams: Promise.resolve({}) })).rejects.toThrow("redirect /app/prices");
    expect(redirect).toHaveBeenCalledWith("/app/prices");
    expect(prices).not.toHaveBeenCalled();
  });

  it.each(["bank", "stablecoin", "gateways"])("preserves the shared %s comparison", async mode => {
    const params = { mode, from: "GBP", to: "EUR", amount: "1234.50", provider: "sample", profile: "business", direction: "send", purpose: "A & B" };
    await expect(PublicPricesPage({ searchParams: Promise.resolve(params) })).rejects.toThrow("redirect");
    expect(redirect).toHaveBeenCalledWith("/app/prices?" + new URLSearchParams(params));
    expect(prices).not.toHaveBeenCalled();
  });

  it.each([["gateways", "gateway calculator GB"], ["stablecoin", "locked"]] as const)(
    "uses the expected guest access for %s", async (mode, expected) => {
      session.mockResolvedValue(null);
      const page = await PublicPricesPage({ searchParams: Promise.resolve({ mode }) });
      expect(renderToStaticMarkup(page)).toContain(">" + expected + "</div>");
      expect(prices).not.toHaveBeenCalled();
      expect(redirect).not.toHaveBeenCalled();
    },
  );

  it("keeps the public calculator available without a session", async () => {
    session.mockResolvedValue(null);
    prices.mockResolvedValue({ initial: {}, currencies: [] });
    const params = { from: "GBP", to: "EUR" };
    await PublicPricesPage({ searchParams: Promise.resolve(params) });
    expect(redirect).not.toHaveBeenCalled();
    expect(prices).toHaveBeenCalledWith(params, null, "GB", "personal", { converter: true });
  });
});
