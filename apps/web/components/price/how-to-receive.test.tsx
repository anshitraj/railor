import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { ReceiveChannel, ReceiveChannelGroup } from "../../lib/how-to-receive";
import { HowToReceive } from "./how-to-receive";

function render(to: string) {
  const channels: ReceiveChannel[] = ["bank", "collection", "wallet", "upi_mobile", "cash"];
  const groups: ReceiveChannelGroup[] = channels.map(channel => ({
    channel, label: channel, shortLabel: channel, tagline: "", whereItLands: "",
    accountNeeded: false, accountRequirement: "", detailsNeeded: ["Account"], corridorNote: null, providers: [],
  }));
  return renderToStaticMarkup(<HowToReceive selected={null} from="USD" to={to} groups={groups} />);
}

describe("Receiving method illustrations", () => {
  it("gives each destination one illustration and groups collection with bank", () => {
    const html = render("INR");
    expect(html.match(/data-method="[^"]+"/g)).toEqual([
      'data-method="bank"', 'data-method="wallet"', 'data-method="upi"', 'data-method="cash"',
    ]);
    expect(html).toContain("UPI");
    expect(html).toContain("Cash pickup");
  });

  it("uses mobile wallet artwork for non-INR payouts", () => {
    const html = render("KES");
    expect(html).toContain('data-method="upi_mobile"');
    expect(html).toContain("Mobile wallet");
    expect(html).not.toContain('data-method="upi"');
  });
});
