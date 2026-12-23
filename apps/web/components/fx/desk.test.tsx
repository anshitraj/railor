import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { FxDesk } from "./desk";

vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams("from=USD&to=INR&amount=1000") }));
vi.mock("../../app/app/prices/actions", () => ({}));
vi.mock("../../app/app/fx/outcomes", () => ({}));
vi.mock("./intelligence-desk", () => ({ IntelligenceDesk: () => null }));
vi.mock("./quotes", () => ({ Quotes: () => null, useQuotes: () => ({rows:[], result:null}) }));
vi.mock("./route-picker", () => ({ RoutePicker: () => null }));
vi.mock("./report", () => ({ Report: () => <section>History</section> }));
vi.mock("../price/alert-channels", () => ({ AlertChannels: () => null }));

function renderMonitor(canEdit: boolean) {
  return renderToStaticMarkup(<FxDesk mode="monitor" business initial={[]} email="member@example.test" plan="free" canEdit={canEdit}/>);
}

it("offers an alert before history even on an empty business watchlist", () => {
  const html = renderMonitor(true);
  expect(html).toContain("Set rate alert");
  expect(html).toContain("Save route");
  expect(html).toContain('role="status"');
  expect(html.indexOf("Set rate alert")).toBeLessThan(html.indexOf("History"));
});

it("keeps the monitor readable without offering mutations to viewers", () => {
  const html = renderMonitor(false);
  expect(html).toContain("FX monitor");
  expect(html).toContain("History");
  expect(html).not.toContain("Set rate alert");
  expect(html).not.toContain("Save route");
});
