import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, expect, it, vi } from "vitest";
import UpgradePage from "./page";

const state = vi.hoisted(() => ({ region: "INR", trial: false, manager: true }));
vi.mock("server-only", () => ({}));
vi.mock("../../../lib/auth", () => ({ getSession: async () => ({
  organization: { id: "workspace" }, user: { id: "user", email: "person@example.test" }, role: state.manager ? "owner" : "member",
}) }));
vi.mock("../../../lib/messaging", () => ({ channelConfigured: () => false }));
vi.mock("../../../lib/wallet", () => ({ WALLET_USAGE_PRICE_CENTS: { whatsapp_alert: 1, daily_update: 1 } }));
vi.mock("../../../lib/billing/region", () => ({ billingRegion: async () => state.region }));
vi.mock("../../../lib/billing/config", () => ({ availableMethods: () => ({ cardProvider: "dodo", card: true }) }));
vi.mock("../../../lib/entitlements", () => ({ getEntitlement: async () => ({ trial: state.trial, plan: state.trial ? "plus" : "free" }) }));
vi.mock("@railor/database", () => ({
  getDb: async () => ({}),
  currentBillingSubscription: async () => state.trial ? {
    status: "active", plan: "plus", currency: state.region, trialEndsAt: new Date("2027-01-07T01:00:00Z"),
  } : null,
}));

const render = async () => renderToStaticMarkup(await UpgradePage({ searchParams: Promise.resolve({}) }));
beforeEach(() => { state.manager = true; state.trial = false; });

it.each([["INR", "₹99", "₹299"], ["USD", "$2.99", "$6.99"]])("offers immediate paid checkout in %s and keeps Free unchanged", async (region, personal, freelancer) => {
  state.region = region;
  const html = await render();
  expect(html).not.toMatch(/trial|Try free for 1 day|after 24 hours/i);
  for (const price of [personal, freelancer, "$49"]) expect(html).toContain(price);
  for (const plan of ["Personal", "Freelancer"]) expect(html).toContain(`Pay for ${plan} with Dodo Payments`);
  expect(html).toContain("Pay today, renew monthly");
  expect(html).toContain("200 signup credits, once");
  expect(html).toContain("Free basic Metabolic queries");
});
it("shows the actual trial deadline and cancellation instead of trial checkout", async () => {
  state.trial = true;
  const html = await render();
  expect(html).toContain("Thu, 07 Jan 2027 01:00:00 GMT");
  expect(html).toContain("Cancel trial renewal");
  expect(html).not.toContain("Try free for 1 day");
});
it("restricts checkout to workspace managers", async () => {
  state.manager = false;
  expect(await render()).not.toContain("/api/billing/checkout");
});
