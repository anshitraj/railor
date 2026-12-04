import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { StablecoinQuote } from "./stablecoin-quote";

const text = (markup: string) => markup.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();

describe("StablecoinQuote provider cards", () => {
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
    expect(shown).toContain("BPS = 35");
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

  it("renders exact fee percentages and network badges on personal USDT tron INR rails", () => {
    const markup = renderToStaticMarkup(
      <StablecoinQuote
        initial={{ asset: "USDT", network: "tron", destination: "INR", amount: 1000, profile: "personal" }}
        locked
      />,
    );
    const shown = text(markup);

    expect(shown).not.toContain("Confirm at provider");
    expect(shown).not.toContain("Switch network");
    expect(shown).toContain("₹50 + 3 USDT fee");
    expect(shown).toContain("Tron");
  });
});
