import { describe, expect, it } from "vitest";
import { compareSavings, detectBank, detectProvider, roundQuoteAmount, type QuoteRow } from "./audit-parties";

describe("detectProvider", () => {
  it("reads the provider from the file name first", () => {
    expect(detectProvider("skydo_payouts_nov.pdf", "Wise Wise Wise")?.slug).toBe("skydo");
    expect(detectProvider("wise-payouts.pdf", "")?.slug).toBe("wise");
  });
  it("otherwise picks the provider the report names most", () => {
    expect(detectProvider("report.pdf", "Payoneer statement\nPayoneer fee\nWise")?.slug).toBe("payoneer");
    expect(detectProvider("report.pdf", "nothing here")).toBeNull();
  });
  it("does not read 'wisely' as Wise", () => {
    expect(detectProvider("report.pdf", "spend wisely")).toBeNull();
  });
});

describe("detectBank", () => {
  it("finds the bank by name or IFSC", () => {
    expect(detectBank("statement.pdf", "HDFC BANK LTD\nIFSC HDFC0001234")?.slug).toBe("hdfc-bank");
    expect(detectBank("statement.pdf", "Branch IFSC: ICIC0000123")?.slug).toBe("icici-bank");
    expect(detectBank("Acct_Statement_XX1234.pdf", "plain")).toBeNull();
  });
  it("lets the statement's own bank beat a bank named once in a narration", () => {
    expect(detectBank("s.pdf", "AXIS BANK statement\nAxis Bank branch\nNEFT from HDFC BANK")?.slug).toBe("axis-bank");
  });
});

const row = (slug: string, name: string, recipientAmount: number, extra: Partial<QuoteRow> = {}): QuoteRow => ({ providerSlug: slug, providerName: name, recipientAmount, partial: false, costComplete: true, side: "recipient", basis: "published", ...extra });

describe("compareSavings", () => {
  const rows = [
    row("skydo", "Skydo", 90_000),
    row("dashx", "DashX", 92_000),
    row("wise", "Wise", 91_500, { side: "payer", partial: true }),
    row("wise", "Wise Business", 90_500, { partial: true, costComplete: false }),
    row("bank", "Some bank", 95_000, { basis: "market_estimate" }),
  ];

  it("scales today's rates to the audited payouts", () => {
    const view = compareSavings(rows, 1000, "skydo", 900_000);
    expect(view.used?.name).toBe("Skydo");
    const dashx = view.others.find((other) => other.slug === "dashx")!;
    // 900,000 needed 10,000 units at Skydo's 90; DashX pays 92 per unit.
    expect(dashx.difference).toBe(20_000);
    expect(view.others.some((other) => other.slug === "bank")).toBe(false);
  });

  it("prefers a provider's receiving-side price over a payer-side one", () => {
    const view = compareSavings(rows, 1000, "wise", 905_000);
    expect(view.used?.name).toBe("Wise Business");
    expect(view.used?.complete).toBe(false);
    expect(view.others.find((other) => other.slug === "skydo")!.difference).toBe(-5_000);
  });

  it("has no differences when the used provider has no price", () => {
    const view = compareSavings(rows, 1000, "payoneer", 100_000);
    expect(view.used).toBeNull();
    expect(view.others.every((other) => other.difference === 0)).toBe(true);
    expect(view.others[0]!.slug).toBe("dashx");
  });
});

describe("roundQuoteAmount", () => {
  it("rounds to two significant figures within bounds", () => {
    expect(roundQuoteAmount(1234)).toBe(1200);
    expect(roundQuoteAmount(7)).toBe(100);
    expect(roundQuoteAmount(Number.NaN)).toBe(1000);
  });
});
