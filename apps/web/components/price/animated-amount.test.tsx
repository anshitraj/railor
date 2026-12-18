import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { QuoteAmount, RollingNumber, RollingPrice, RollingRate } from "./animated-amount";

describe("quote number rendering", () => {
  it("preserves grouping, exchange rate precision, units and plain accessible text", () => {
    expect(renderToStaticMarkup(<RollingPrice locale="en-IN" value={123456.78} />)).toBe("1,23,456.78");
    expect(renderToStaticMarkup(<RollingRate value={90.123456} />)).toBe("90.1235");
    expect(renderToStaticMarkup(<RollingNumber value={2.5} suffix=" USD" />)).toBe("2.50 USD");
    expect(renderToStaticMarkup(<QuoteAmount value={null} placeholder="…" />)).toBe("…");
  });
});
