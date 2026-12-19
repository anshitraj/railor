import { describe, expect, it } from "vitest";
import { hasDashxInrRoute, networksFor, notIssuedReason, parseStablecoinProfile, stablecoinInitial, stablecoinRoutes, swapOption, TOKENS } from "./stablecoin-routes";
import { cashOutVenuesFor, venueDepositRestriction, venueSupportsProfile } from "./stablecoin-cash-out";

describe("stablecoin swap links", () => {
  it("prefills Uniswap with the issuer addresses, chain and amount", () => {
    const option = swapOption("USDT", "ethereum", 1700);
    expect(option.kind).toBe("uniswap");
    if (option.kind !== "uniswap") return;
    const url = new URL(option.url);
    expect(url.origin + url.pathname).toBe("https://app.uniswap.org/swap");
    expect(Object.fromEntries(url.searchParams)).toEqual({ chain: "ethereum", inputCurrency: TOKENS.USDT.addresses.ethereum, outputCurrency: TOKENS.EURC.addresses.ethereum, value: "1700", field: "input" });
  });

  it("uses Base addresses on Base", () => {
    const option = swapOption("USDC", "base", 50);
    expect(option.kind === "uniswap" && new URL(option.url).searchParams.get("outputCurrency")).toBe("0x60a3E35Cc302bFA44Cb288Bc5a4F316Fdb1adb42");
  });

  it("sends Solana swaps to Titan with both mints, without claiming a prefill", () => {
    expect(swapOption("USDT", "solana", 100)).toEqual({ kind: "titan", name: "Titan", url: "https://app.titan.exchange/swap", network: "solana", prefilled: false, mints: { from: "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB", to: "HzwqbKZw8HxMN6bF2yFZNrht3c2iXXzpKcFu7uBEDKtr" } });
  });

  it("explains networks where EURC isn't issued instead of linking anywhere", () => {
    expect(swapOption("USDT", "tron", 100)).toMatchObject({ kind: "none", reason: expect.stringContaining("EURC on Tron") });
    expect(swapOption("USDC", "polygon", 100).kind).toBe("none");
  });

  it("only offers networks the issuer lists", () => {
    expect(networksFor("USDT")).toEqual(["ethereum", "avalanche", "solana", "tron", "ton", "aptos"]);
    expect(networksFor("USDC")).toEqual(["ethereum", "base", "arbitrum", "optimism", "polygon", "avalanche", "arc", "solana", "aptos"]);
  });

  it("explains networks an issuer doesn't use, instead of hiding them", () => {
    expect(notIssuedReason("USDT", "arc")).toContain("Tether doesn’t list USDT on Arc");
    expect(notIssuedReason("USDT", "base")).toContain("bridged copy");
    expect(notIssuedReason("USDC", "bnb")).toContain("Circle doesn’t issue USDC on BNB Chain");
  });

  it("swaps USDC to EURC on Arc only where a DEX link is verified", () => {
    expect(swapOption("USDC", "arc", 100)).toMatchObject({ kind: "none", reason: expect.stringContaining("No verified swap link for Arc") });
    expect(swapOption("USDC", "avalanche", 100).kind).toBe("uniswap");
  });

  it("supports non-EURC stablecoin swaps across EVM L2s (Arbitrum, Optimism, Polygon) and Solana", () => {
    const arb = swapOption("USDC", "arbitrum", 500, "USDT");
    expect(arb.kind).toBe("uniswap");
    if (arb.kind === "uniswap") {
      const url = new URL(arb.url);
      expect(url.searchParams.get("chain")).toBe("arbitrum");
      expect(url.searchParams.get("inputCurrency")).toBe(TOKENS.USDC.addresses.arbitrum);
      expect(url.searchParams.get("outputCurrency")).toBe("0xFd086bC7CD5C481DCC9C85ebE478A1C0b69FCbb9");
    }

    const op = swapOption("USDC", "optimism", 500, "USDT");
    expect(op.kind === "uniswap" && new URL(op.url).searchParams.get("outputCurrency")).toBe("0x94b008aA00579c1307B0EF2c499aD98a8ce58e58");

    const poly = swapOption("USDC", "polygon", 500, "USDT");
    expect(poly.kind === "uniswap" && new URL(poly.url).searchParams.get("outputCurrency")).toBe("0xc2132D05D31c914a87C6611C10748AEb04B58e8F");

    const sol = swapOption("USDC", "solana", 500, "USDT");
    expect(sol).toMatchObject({ kind: "titan", network: "solana", mints: { from: TOKENS.USDC.addresses.solana, to: TOKENS.USDT.addresses.solana } });

    expect(swapOption("USDC", "ethereum", 100, "USDC")).toMatchObject({ kind: "none" });
    expect(stablecoinInitial({ dest: "USDT" }).destination).toBe("USDT");
    expect(stablecoinInitial({ dest: "USDC" }).destination).toBe("USDC");
    expect(stablecoinRoutes("USDC", "ethereum", "USDT", 500)).toEqual([]);
  });
});

describe("stablecoin off-ramp routes", () => {
  it("keeps bank EUR, on-chain EURC and MoneyGram cash pickup distinct", () => {
    expect(stablecoinInitial({ dest: "eur" }).destination).toBe("EUR");
    expect(stablecoinInitial({ dest: "EURC" }).destination).toBe("EURC");
    expect(stablecoinInitial({ dest: "mxn" }).destination).toBe("MXN");
    expect(stablecoinRoutes("USDC", "solana", "MXN", 1_000)).toMatchObject([
      { slug: "moneygram", delivers: expect.stringContaining("MXN cash pickup"), price: "Quote in supported wallet" },
    ]);
    expect(stablecoinRoutes("USDT", "solana", "MXN", 1_000)).toEqual([]);
    expect(stablecoinRoutes("USDC", "base", "MXN", 1_000)).toEqual([]);
  });

  it("keeps payout amounts out of static route cards", () => {
    const routes = stablecoinRoutes("USDT", "tron", "INR", 1700);
    expect(routes.map((route) => route.id).slice(-2)).toEqual(["xflow-stablecoins", "tether-redemption"]);
    expect(routes.find((route) => route.id === "xflow-stablecoins")).toMatchObject({ price: "Price on request", delivers: "INR in your Indian bank account" });
    expect(routes.every((route) => !/^(?:₹|INR \d)/.test(route.price))).toBe(true);
  });

  it("applies Tether's published minimum and fee", () => {
    const tether = (amount: number) => stablecoinRoutes("USDT", "ethereum", "INR", amount).find((route) => route.id === "tether-redemption")!;
    expect(tether(1700).price).toBe("Below the USD 100,000 minimum");
    expect(tether(100_000).price).toBe("Fee USD 1,000");
    expect(tether(2_500_000).price).toBe("Fee USD 2,500");
  });

  it("offers XEROF for USDT or USDC sent on Ethereum, as price on request", () => {
    for (const asset of ["USDT", "USDC"] as const) {
      const routes = stablecoinRoutes(asset, "ethereum", "INR", 1700);
      const order = routes.map((route) => route.id);
      expect(order.indexOf("xerof-payouts")).toBe(order.indexOf("xflow-stablecoins") + 1);
      const xerof = routes.find((route) => route.id === "xerof-payouts")!;
      expect(xerof).toMatchObject({ provider: "XEROF", slug: "xerof", price: "Price on request", delivers: "INR in a bank account in India", sourceUrl: "https://xerof.com/payouts/india" });
      expect(xerof.caution).toBeUndefined();
      expect(xerof.points[0]).toContain("Ethereum (ERC-20) only");
      // The published fee components are stated, but no INR total is invented from them.
      expect(xerof.priceNote).toContain("1.00%");
      expect(xerof.priceNote).toContain("0.25%");
      expect(xerof.priceNote).toContain("no INR total is published");
    }
  });

  it("hides XEROF on networks it cannot be funded from, and for the EURC destination", () => {
    for (const [asset, network] of [["USDT", "tron"], ["USDT", "solana"], ["USDC", "polygon"], ["USDC", "base"], ["USDC", "arbitrum"], ["USDC", "solana"]] as const) {
      expect(stablecoinRoutes(asset, network, "INR", 1700).some((route) => route.id === "xerof-payouts"), `${asset} on ${network}`).toBe(false);
    }
    // XEROF pays fiat EUR into a bank over SEPA; that is not EURC.
    expect(stablecoinRoutes("USDC", "ethereum", "EURC", 1700).some((route) => route.id === "xerof-payouts")).toBe(false);
  });

  it("flags EVM chains Xflow doesn't name", () => {
    expect(stablecoinRoutes("USDC", "base", "INR", 500).find(route => route.id === "xflow-stablecoins")?.caution).toContain("Base");
    expect(stablecoinRoutes("USDC", "polygon", "INR", 500).find(route => route.id === "xflow-stablecoins")?.caution).toBeUndefined();
  });

  it("lists SETTLE only for documented token networks that the issuer supplies", () => {
    const route = stablecoinRoutes("USDC", "base", "INR", 1000).find(entry => entry.id === "settle-inr");
    expect(route).toMatchObject({ price: "0.50% illustrative fee", sourceUrl: "https://settle.ledgerpe.com/convert/usdc-inr" });
    expect(stablecoinRoutes("USDT", "base", "INR", 1000).some(entry => entry.id === "settle-inr")).toBe(Boolean(TOKENS.USDT.addresses.base));
    expect(stablecoinRoutes("USDC", "base", "EURC", 1000).some(entry => entry.id === "settle-inr")).toBe(false);
  });

  it("lists Disburz’s published fee only on the USDT Tron route", () => {
    expect(stablecoinRoutes("USDT", "tron", "INR", 1000).find(entry => entry.id === "disburz-inr")).toMatchObject({ price: "Fee ₹50 + 3 USDT" });
    expect(stablecoinRoutes("USDT", "ethereum", "INR", 1000).some(entry => entry.id === "disburz-inr")).toBe(false);
  });

  it("includes DashX on INR stablecoin routes with 0.35% + USD 3 FIRA and flags unsupported chains", () => {
    for (const [asset, network] of [["USDC", "polygon"], ["USDC", "base"], ["USDC", "arbitrum"], ["USDC", "solana"], ["USDT", "solana"]] as const) {
      expect(hasDashxInrRoute(asset, network), `${asset} on ${network}`).toBe(true);
      const dashx = stablecoinRoutes(asset, network, "INR", 1000).find(entry => entry.id === "dashx-stablecoins");
      expect(dashx).toMatchObject({
        provider: "DashX",
        slug: "dashx",
        price: "0.35% fee + USD 3 FIRA",
        feeBps: 35,
        timing: "Within 24 hours",
        networkSupported: true,
        sourceUrl: "https://dashx.xyz/pricing",
      });
      expect(dashx?.caution).toBeUndefined();
    }

    for (const [asset, network] of [["USDT", "ethereum"], ["USDT", "tron"], ["USDC", "ethereum"]] as const) {
      expect(hasDashxInrRoute(asset, network), `${asset} on ${network}`).toBe(false);
      const dashx = stablecoinRoutes(asset, network, "INR", 1000).find(entry => entry.id === "dashx-stablecoins");
      expect(dashx).toMatchObject({ provider: "DashX", slug: "dashx", networkSupported: false });
      expect(dashx?.caution).toContain("Polygon, Base, Arbitrum and Solana only");
    }

    expect(stablecoinRoutes("USDC", "base", "EURC", 1000).some(entry => entry.id === "dashx-stablecoins")).toBe(false);
    expect(stablecoinRoutes("USDC", "solana", "EUR", 1000).some(entry => entry.id === "dashx-stablecoins")).toBe(false);
  });

  it("offers Circle Mint for USDC only, and no INR route when the goal is EURC", () => {
    expect(stablecoinRoutes("USDC", "ethereum", "EURC", 500).map((route) => route.id)).toEqual(["circle-mint"]);
    expect(stablecoinRoutes("USDT", "ethereum", "EURC", 500)).toEqual([]);
  });

  it("filters stablecoin routes and venues by Personal, Freelancer, and Business profile", () => {
    expect(parseStablecoinProfile("sole_proprietor")).toBe("freelancer");
    expect(stablecoinInitial({ profile: "business" }).profile).toBe("business");
    expect(stablecoinInitial({}, "freelancer").profile).toBe("freelancer");

    // Personal INR: retail cash-outs & P2P, no B2B export-only or institutional routes.
    const personalInr = stablecoinRoutes("USDC", "solana", "INR", 1000, "personal").map((r) => r.id);
    expect(personalInr).toEqual(["moneygram-ramps", "settle-inr"]);
    expect(personalInr).not.toContain("dashx-stablecoins");
    expect(personalInr).not.toContain("xflow-stablecoins");
    expect(personalInr).not.toContain("circle-mint");

    // Freelancer INR: DashX & Xflow export routes included (with e-FIRA), no MoneyGram cash pickup or institutional Circle Mint.
    const freelancerInr = stablecoinRoutes("USDC", "solana", "INR", 1000, "freelancer").map((r) => r.id);
    expect(freelancerInr).toEqual(["settle-inr", "dashx-stablecoins", "xflow-stablecoins"]);
    expect(freelancerInr).not.toContain("moneygram-ramps");
    expect(freelancerInr).not.toContain("circle-mint");

    // Business INR: export & institutional routes only (DashX, Xflow, Circle Mint), no retail consumer ramps.
    const businessInr = stablecoinRoutes("USDC", "solana", "INR", 1000, "business").map((r) => r.id);
    expect(businessInr).toEqual(["dashx-stablecoins", "xflow-stablecoins", "circle-mint"]);
    expect(businessInr).not.toContain("settle-inr");
    expect(businessInr).not.toContain("moneygram-ramps");

    // Circle Mint EURC is business/institutional only.
    expect(stablecoinRoutes("USDC", "ethereum", "EURC", 1000, "personal")).toEqual([]);
    expect(stablecoinRoutes("USDC", "ethereum", "EURC", 1000, "freelancer")).toEqual([]);
    expect(stablecoinRoutes("USDC", "ethereum", "EURC", 1000, "business").map((r) => r.id)).toEqual(["circle-mint"]);

    // Global cash-out: Korean resident-only KRW venues are filtered out for Business, kept for Personal.
    expect(cashOutVenuesFor("KRW", "personal").map((v) => v.slug)).toEqual(["upbit", "bithumb", "coinone"]);
    expect(cashOutVenuesFor("KRW", "business")).toEqual([]);
    expect(venueSupportsProfile("kraken", "business")).toBe(true);
    expect(venueSupportsProfile("upbit", "business")).toBe(false);
    expect(venueSupportsProfile("upbit", "business", "KRW")).toBe(false);
    expect(venueSupportsProfile("upbit", "business", "SGD")).toBe(true);
    expect(cashOutVenuesFor("SGD", "business").map((v) => v.slug)).toContain("upbit");
    expect(cashOutVenuesFor("IDR", "business").map((v) => v.slug)).toContain("upbit");
    expect(cashOutVenuesFor("THB", "business").map((v) => v.slug)).toEqual(["bitkub", "upbit"]);

    const bitkub = cashOutVenuesFor("THB").find((v) => v.slug === "bitkub")!;
    expect(venueDepositRestriction(bitkub, "USDC", "solana", "THB")).toBeNull();
    expect(bitkub.tradeUrl("USDC", "THB")).toBe("https://www.bitkub.com/market/USDC");

    const upbit = cashOutVenuesFor("SGD").find((v) => v.slug === "upbit")!;
    expect(venueDepositRestriction(upbit, "USDT", "solana", "SGD")).toBeNull();
    expect(venueDepositRestriction(upbit, "USDC", "solana", "SGD")).toContain("USDT only");
    expect(venueDepositRestriction(upbit, "USDC", "solana", "KRW")).toBeNull();
  });

  it("populates fee metadata, supported networks, and delivery timing on every stablecoin route card", () => {
    const samples = [
      ...stablecoinRoutes("USDT", "ethereum", "INR", 1000),
      ...stablecoinRoutes("USDT", "tron", "INR", 1000),
      ...stablecoinRoutes("USDC", "solana", "INR", 1000),
      ...stablecoinRoutes("USDC", "ethereum", "EURC", 1000),
    ];
    for (const route of samples) {
      expect(route.feeBps !== undefined || Boolean(route.feeSummary), `${route.id} missing fee`).toBe(true);
      expect(route.timing, `${route.id} missing timing`).toBeTruthy();
      expect(route.supportedNetworks?.length ?? 0, `${route.id} missing supportedNetworks`).toBeGreaterThan(0);
    }

    const dashx = stablecoinRoutes("USDT", "ethereum", "INR", 1000).find((r) => r.id === "dashx-stablecoins");
    expect(dashx?.supportedNetworks).toEqual(["solana"]);

    const dashxUsdc = stablecoinRoutes("USDC", "polygon", "INR", 1000).find((r) => r.id === "dashx-stablecoins");
    expect(dashxUsdc?.supportedNetworks).toEqual(["polygon", "base", "arbitrum", "solana"]);

    const circle = stablecoinRoutes("USDC", "ethereum", "EURC", 1000).find((r) => r.id === "circle-mint");
    expect(circle?.feeBps).toBe(0);
    expect(circle?.feeSummary).toBe("$0.00 fee (0%)");
  });
});
