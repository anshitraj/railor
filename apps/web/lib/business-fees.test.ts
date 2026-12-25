import { describe, expect, it } from "vitest";
import { businessFeeFigures as figures, relayFeePages, vertoFeePages } from "./business-fees";
import { orbitFeePages } from "./orbit-fees";
import { ruyaBusiness, ruyaPersonal } from "./ruya-fees";

describe("published business fees", () => {
  const india = orbitFeePages[0].url, philippines = orbitFeePages[1].url;
  const sentence = "Sending INR from Australia with OrbitRemit is fee-free.";
  it("treats an explicit Australian waiver as a priced observation and ignores neighbouring fees", () => {
    expect(figures(india, sentence + " Sending INR from New Zealand costs $9 per transaction.")).toEqual(["Bank fee AUD 0"]);
    expect(figures(orbitFeePages[2].url, "Sending GBP from Australia or New Zealand with OrbitRemit has no transfer fee."))
      .toEqual(["Bank fee AUD 0"]);
    expect(figures(orbitFeePages[3].url, "Sending USD from Australia or New Zealand with OrbitRemit costs $7.50 per transaction, and transfers over $2,500 are fee-free."))
      .toEqual(["Bank fee AUD 7.5", "Waiver over AUD 2500"]);
  });
  it("prices the bank option separately from wallet and overseas exceptions", () => {
    const text = "Sending PHP from Australia with OrbitRemit costs just $9 per transaction, however sending to GCash or other supported mobile wallets is fee-free ($0). " +
      "Sending NZD from New Zealand to the Philippines costs $2 for wallets and $12 to a bank. All transfers over $8,765 are fee-free.";
    expect(figures(philippines, text)).toEqual(["Bank fee AUD 9", "Waiver over AUD 8765"]);
    expect(figures(philippines, text.replace("GCash", "bank accounts"))).toEqual([]);
  });
  it("refuses ambiguous, promotional and incomplete readings and never takes a generic fee instead", () => {
    for (const text of [sentence + "\n" + sentence, "For selected customers " + sentence, "Fee $123",
      sentence.replace("is fee-free.", "is fee-free for new customers."), "Sending NZD from New Zealand costs $15."]) {
      expect(figures(india, text)).toEqual([]);
    }
    expect(figures(philippines, sentence)).toEqual([]);
    expect(figures("https://example.invalid/india", sentence)).toBeNull();
  });

  it("does not mix account types, currency labels or tax treatment on a UAE tariff", () => {
    const page = ["(Transfer fees include VAT)", ...["China","The United States of America","The United Kingdom",
      "India","Sri Lanka","Philippines","Indonesia"].map(c=>"Fees (including VAT) : AED 13\n### "+c),
      "Receive Money From Overseas", "Unrelated AED 77"].join("\n");
    expect(figures(ruyaBusiness, page)).toContain("INR AED 13 incl. VAT");
    expect(figures(ruyaPersonal, page)).toEqual([]);
    expect(figures(ruyaBusiness, page.replace("Philippines","India"))).toEqual([]);
    expect(figures(ruyaBusiness, page.replace("include VAT","exclude VAT"))).toEqual([]);
    expect(figures(ruyaBusiness, page.replace("AED","SAR"))).toEqual([]);
  });

  const local = relayFeePages[0].url, swift = relayFeePages[1].url;
  const table = ["Fee $59", "| Plan | Cost per Local Network wire |", "| --- | --- |", "| Scale Plan | $8.75 USD |",
    "| Starter Plan | $19 USD |", "| Grow Plan | $13 USD |"].join("\n");
  it("associates each wire fee with a specific plan and network even if the order changes", () => {
    expect(figures(local, table)).toEqual(["Starter USD 19", "Grow USD 13", "Scale USD 8.75"]);
    expect(figures(swift, table)).toEqual([]);
    const other = table.replace("Cost per Local Network", "Fee per SWIFT").replaceAll(" USD", "");
    expect(figures(swift, other)).toEqual(figures(local, table));
    expect(figures(swift, other.replace("19", "32"))).not.toEqual(figures(swift, other));
  });
  it("requires an intact unique plan table", () => {
    for (const text of [table + "\n" + table, table.replace("Grow Plan", "Starter Plan"), table.replace("USD", "CAD"),
      table.replace("$19", "$19+"), table + "\n| Additional plan | $42 |"]) expect(figures(local, text)).toEqual([]);
  });
  it("keeps Verto collection fees and the card markup out of outgoing bank fees", () => {
    const page = ["- Collection fee 3%", "- Local payment fees", ...Array(4).fill("- Free"),
      "- International payment fees*** SWIFT", "- 9 USD", "- 5 USD", "- 3 USD", "- Custom", "##### Hold", "- 2% card fee"].join("\n");
    const url = vertoFeePages[0].url;
    expect(figures(url, page)).toEqual(["Local Free / Free / Free / Free", "SWIFT 9 USD / 5 USD / 3 USD / Custom"]);
    expect(figures(url, page.replace("Local payment", "Local collection"))).toEqual([]);
    expect(figures(url, page.replace("9 USD", "varies"))).toEqual([]);
    expect(figures(url, page.replace("Custom","3 USD\n- Custom"))).toEqual([]);
  });
});
