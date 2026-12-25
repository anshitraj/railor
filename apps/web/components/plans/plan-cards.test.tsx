import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { PlanCards } from "./plan-cards";

vi.mock("../../lib/billing/config", () => ({ availableMethods: () => ({ card: true, cardProvider: "dodo" }) }));
vi.mock("../../lib/wallet", () => ({ WALLET_USAGE_PRICE_CENTS: { whatsapp_alert: 1, daily_update: 1 } }));
vi.mock("../../lib/messaging", () => ({ channelConfigured: () => false }));

it.each([["free", "20 / min, 500 / month"], ["plus", "20 / min, 500 / month"], ["business", "120 / min, 20,000 / month"]] as const)(
  "places the free API before enterprise and shows the %s plan's API speed",
  (current, allowance) => {
    const html = renderToStaticMarkup(<PlanCards current={current} forSale={["plus","business"]} action={id => <a href={"/" + id}>{id}</a>} />);
    expect(html.match(/data-plan="[^"]+"/g)).toEqual(["free","plus","freelancer","business"].map(id => 'data-plan="' + id + '"'));
    expect(html).not.toContain("$0.005");
    expect(html).toContain("Free API");
    expect(html).toContain("API: " + allowance);
    expect(html).toContain('href="/developer"');
    expect(html).toContain('href="/enterprise"');
    expect(html.indexOf("Enterprise")).toBeGreaterThan(html.indexOf("Free API"));
    expect(html.match(/Current plan/g)).toHaveLength(1);
  }
);

it.each([
  ["INR", "₹99", "₹299", 90, 300],
  ["USD", "$2.99", "$6.99", 200, 500],
] as const)("renders the detected %s offers and labeled regional alternatives alongside global Business", (region, personal, freelancer, first, second) => {
  const html = renderToStaticMarkup(<PlanCards region={region} action={() => null} />);
  for (const price of [personal, freelancer, "$49"]) expect(html).toContain(price);
  for (const count of [first, second, 900]) expect(html).toContain(`${count} credits per paid month`);
  expect(html).toContain("200 signup credits");
  expect(html).not.toMatch(/trial|try free for 1 day/i);
  expect(html).toContain(region === "INR" ? "Outside India · US$2.99/month" : "India · ₹99/month");
  expect(html).toContain("12 saved routes");
  expect(html).toContain("3 saved corridor searches");
  expect(html).not.toContain("<select");
});
