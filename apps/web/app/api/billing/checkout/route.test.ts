import { describe, expect, it, vi } from "vitest";

const startCheckout = vi.fn(async () => ({ redirect: "https://checkout.dodopayments.com/session/cks_1?a=1&b=2" }));
vi.mock("server-only", () => ({}));
vi.mock("../../../../lib/auth", () => ({ getSession: async () => ({ organization: { id: "org" }, user: { id: "user" } }) }));
vi.mock("../../../../lib/billing/service", () => ({ BillingError: class extends Error {}, startCheckout }));
vi.mock("../../../../lib/rate-limit", () => ({ consumeLimit: async () => true }));
vi.mock("../../../../lib/security", () => ({ requestOrigin: () => "https://www.railor.test" }));

const { POST } = await import("./route");

const pay = () => POST(new Request("https://www.railor.test/api/billing/checkout", { method: "POST", body: new URLSearchParams({ purpose: "top_up", amount: "1000", method: "card" }) }));

describe("checkout", () => {
  // A redirect here is blocked by the site's `form-action 'self'`, which left the button on "Opening checkout…".
  it("leaves for the payment page without redirecting the form post", async () => {
    const response = await pay();
    expect(response.status).toBe(200);
    expect(response.headers.get("location")).toBeNull();
    expect(await response.text()).toContain(`content="0;url=https://checkout.dodopayments.com/session/cks_1?a=1&amp;b=2"`);
  });

  it("still redirects within the site", async () => {
    startCheckout.mockResolvedValueOnce({ redirect: "/app/upgrade?billing=plan_changed" });
    const response = await pay();
    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe("https://www.railor.test/app/upgrade?billing=plan_changed");
  });
});
