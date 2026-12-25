import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ComparisonSummary } from "./comparison-layout";

function comparison(...amounts: string[]) {
  return renderToStaticMarkup(<ComparisonSummary context="Test" headline="Comparison"
    cards={amounts.map((value, index) => ({ value, name: "Example " + index, label: "Payout", winner: false }))} />);
}

describe("comparison amounts on narrow screens", () => {
  it("gives both payouts space if either amount needs a whole row", () => {
    for (const amounts of [["TZS 987,654.32", "TZS 12,345,678.90"], ["KES 123,456,789.01", "KES 987,654.32"]]) {
      const markup = comparison(...amounts);
      expect(markup).toContain('data-wide-amount="true"');
      for (const amount of amounts) expect(markup).toContain(amount);
    }
  });

  it("keeps two columns for six-digit bank amounts and wordy gateway labels", () => {
    const markup = comparison("LKR 123,456.78", "LKR 123,457.89");
    expect(markup).not.toContain("data-wide-amount");
    expect(markup.match(/data-long="true"/g)).toHaveLength(2);
    expect(comparison("International cards", "Domestic only")).not.toContain("data-wide-amount");
  });
});
