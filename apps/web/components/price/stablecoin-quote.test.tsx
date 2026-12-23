import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { depositSupport, exchangeBySlug, exchangeCharges, type ExchangeQuote } from "../../lib/india-exchanges";
import { StablecoinQuote, resolveExchangeFeeDisplay } from "./stablecoin-quote";

const text = (markup: string) => markup.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();

describe("StablecoinQuote provider cards", () => {
  it("sends both supported DashX actions through Railor's provider redirect", () => {
    const markup = renderToStaticMarkup(
      <StablecoinQuote initial={{ asset: "USDC", network: "polygon", destination: "INR", amount: 500, profile: "business" }} />,
    );
    expect(markup.match(/href="\/go\/dashx"[^>]*>Open DashX/g)).toHaveLength(2);
  });

  it("summarizes the selected business route and keeps its price details in tabs", () => {
    const markup = renderToStaticMarkup(
      <StablecoinQuote initial={{ asset: "USDT", network: "ethereum", destination: "INR", amount: 1000, profile: "business" }} />,
    );
    const panel = text(markup.split('id="stablecoin-selected-provider"')[1]!.split("</aside>")[0]!);
    expect(panel).toContain("Xflow");
    expect(panel).toContain("Provider fee Partner quote When will you receive? T+2 business days");
    expect(panel).toContain("Open Xflow");
    expect(markup).not.toContain('href="/go/dashx"');
    expect(markup).toContain("/images/provider-details/stablecoin.webp");
    expect(panel).toContain("Overview KYC Fees &amp; limits History");
    expect(text(markup)).not.toContain("Sources checked");
    expect(text(markup).match(/\bHistory\b/g)).toHaveLength(1);
    expect(panel).toContain("Payout destination INR · Bank account");
  });

  it("shows wallet swap details without bank or KYC tabs", () => {
    const markup = renderToStaticMarkup(
      <StablecoinQuote initial={{ asset: "USDT", network: "ethereum", destination: "EURC", amount: 1000 }} />,
    );
    const panel = text(markup.split('id="stablecoin-selected-provider"')[1]!.split("</aside>")[0]!);
    expect(panel).toContain("Overview Swap details History");
    expect(panel).toContain("Payout destination EURC on Ethereum");
    expect(panel).not.toContain("KYC");
    expect(panel).not.toContain("Bank account");
  });

  it("renders supported network chips, BpsBadge, exact fees, and zero Confirm at provider placeholders on business INR rails", () => {
    const markup = renderToStaticMarkup(
      <StablecoinQuote
        initial={{ asset: "USDT", network: "ethereum", destination: "INR", amount: 1000, profile: "business" }}
        locked
      />,
    );
    const shown = text(markup);

    expect(shown).not.toContain("Confirm at provider");
    expect(shown).not.toContain("Switch network");
    expect(shown).toContain("BPS = 65");
    expect(shown).toContain("BPS = 100");
    expect(shown).toContain("BPS = 10");
    expect(shown).toContain("$6.50 fee (0.65%)");
    expect(shown).toContain("Partner-quoted fee");
    expect(shown).toContain("$10.00 fee (1%)");
    expect(shown).toContain("$1,000 min fee (0.1%)");
    expect(shown).toContain("Unsupported on Ethereum · Supports:");
    expect(shown).toContain("Networks:");
    expect(shown).toContain("Ethereum");
    expect(shown).toContain("Solana");
    expect(shown).toContain("Polygon");
    expect(markup).not.toContain("bps = ");
  });

  it("shows supported chains and 0% Circle Mint fee on USDC polygon business rails", () => {
    const markup = renderToStaticMarkup(
      <StablecoinQuote
        initial={{ asset: "USDC", network: "polygon", destination: "INR", amount: 1000, profile: "business" }}
        locked
      />,
    );
    const shown = text(markup);

    expect(shown).not.toContain("Confirm at provider");
    expect(shown).not.toContain("Switch network");
    expect(shown).toContain("BPS = 0");
    expect(shown).toContain("$0.00 fee (0%)");
    expect(shown).toContain("Polygon");
    expect(shown).toContain("Base");
    expect(shown).toContain("Arbitrum");
    expect(shown).toContain("+4 more");
  });

  it("renders exact calculated fees and excludes unquoted noLivePrice exchanges on personal USDT rails", () => {
    const tronMarkup = renderToStaticMarkup(
      <StablecoinQuote
        initial={{ asset: "USDT", network: "tron", destination: "INR", amount: 1000, profile: "personal" }}
        locked
      />,
    );
    const tronText = text(tronMarkup);

    expect(tronText).not.toContain("Confirm at provider");
    expect(tronText).not.toContain("Switch network");
    expect(tronText).not.toContain("Quote unavailable");
    expect(tronText).not.toContain("Check sell rate in app");
    expect(tronText).not.toContain("Mudrex");
    expect(tronText).toContain("₹50 + 3 USDT fee");
    expect(tronText).toContain("4.72 USDT fee (0.47%)");
    expect(tronText).toContain("BPS = 47");
    expect(tronText).toContain("Tron");

    const ethMarkup = renderToStaticMarkup(
      <StablecoinQuote
        initial={{ asset: "USDT", network: "ethereum", destination: "INR", amount: 1000, profile: "personal" }}
        locked
      />,
    );
    const ethText = text(ethMarkup);

    expect(ethText).not.toContain("Quote unavailable");
    expect(ethText).toContain("5.00 USDT fee (0.5%)");
    expect(ethText).toContain("BPS = 50");
  });
});

describe("resolveExchangeFeeDisplay", () => {
  it("computes exact INR charges on a priced exchange breakdown", () => {
    const coindcx = exchangeBySlug("coindcx")!;
    const gross = 103_000;
    const full: ExchangeQuote = {
      slug: "coindcx",
      name: coindcx.name,
      support: depositSupport(coindcx, "USDT", "ethereum"),
      status: "priced",
      checkedAt: "2026-12-04T06:37:00.000Z",
      fill: { filled: 1000, gross, averagePrice: 103, bestBid: 103, short: false },
      breakdown: exchangeCharges(coindcx, gross),
    };
    const res = resolveExchangeFeeDisplay(coindcx, "USDT", 1000, full);
    expect(res).toMatchObject({
      bps: 59,
      level: "low",
      chipLabel: "₹607.70 fee (0.59%)",
    });
  });

  it("computes estimated INR fees for market_reference (KoinBX) and last_trade (SunCrypto)", () => {
    const koinbx = exchangeBySlug("koinbx")!;
    const koinbxQuote: ExchangeQuote = {
      slug: "koinbx",
      name: koinbx.name,
      support: depositSupport(koinbx, "USDT", "ethereum"),
      status: "market_reference",
      checkedAt: "2026-12-04T06:37:00.000Z",
      fill: { filled: 1000, gross: 100_000, averagePrice: 100, bestBid: 100, short: false },
    };
    expect(resolveExchangeFeeDisplay(koinbx, "USDT", 1000, koinbxQuote)).toMatchObject({
      bps: 47,
      chipLabel: "₹470.00 fee (0.47%)",
    });

    const suncrypto = exchangeBySlug("suncrypto")!;
    const suncryptoQuote: ExchangeQuote = {
      slug: "suncrypto",
      name: suncrypto.name,
      support: depositSupport(suncrypto, "USDT", "ethereum"),
      status: "last_trade",
      checkedAt: "2026-12-04T06:37:00.000Z",
      trade: {
        status: "last_trade",
        slug: "suncrypto",
        price: 100,
        size: 100,
        observedAt: "2026-12-04T06:35:00.000Z",
        source: { label: "SunCrypto", url: "https://docs.suncrypto.in/" },
      },
    };
    expect(resolveExchangeFeeDisplay(suncrypto, "USDT", 1000, suncryptoQuote)).toMatchObject({
      bps: 48,
      chipLabel: "₹482.00 fee (0.48%)",
    });
  });

  it("computes GST-inclusive token fee when INR live quote is locked or absent", () => {
    const giottus = exchangeBySlug("giottus")!;
    expect(resolveExchangeFeeDisplay(giottus, "USDT", 1000)).toMatchObject({
      bps: 47,
      level: "low",
      chipLabel: "4.72 USDT fee (0.47%)",
    });
  });
});
