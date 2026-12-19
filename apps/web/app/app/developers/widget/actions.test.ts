import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  session: { user: { email: "alex@example.com" }, organization: { name: "Orbit" } },
  send: vi.fn(async (_message: Record<string, string>) => ({ sent: true })),
  limit: vi.fn(async () => true),
}));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("../../../../lib/auth", () => ({ getSession: async () => mocks.session, requireSession: async () => mocks.session }));
vi.mock("../../../../lib/mail", () => ({ sendMail: mocks.send }));
vi.mock("../../../../lib/security", () => ({ contactEmail: () => "other@example.com" }));
vi.mock("../../../../lib/rate-limit", () => ({ consumeLimit: mocks.limit, requestIdentityFromHeaders: () => "test" }));
vi.mock("../../../../lib/published-widgets", () => ({ isWidget: {} }));
vi.mock("../../../../lib/entitlements", () => ({ getEntitlement: vi.fn() }));
vi.mock("@railor/database", () => ({}));

import { requestWhiteLabel } from "./actions";

const config = { layout: "calculator", profile: "business", amount: 750, from: "GBP", to: "EUR", theme: "dark" };
function inquiry(overrides: Record<string, string> = {}) {
  const form = new FormData();
  for (const [field, value] of Object.entries({
    name: "Alex", email: "reply@example.com", company: "Orbit", domain: "example.com",
    comments: "Use our logo in the payroll view.", to: "other@example.com", topic: "help", ...overrides,
  })) form.set(field, value);
  return form;
}

describe("white-label widget contact", () => {
  beforeEach(() => { vi.clearAllMocks(); mocks.limit.mockResolvedValue(true); });
  it("uses the designated inbox even with a different general contact address", async () => {
    expect(await requestWhiteLabel(config, inquiry())).toEqual({ sent: true });
    const message = mocks.send.mock.calls[0]![0];
    expect(message).toMatchObject({ to: "anshitraj@railor.xyz", replyTo: "reply@example.com",
      subject: "Railor contact · White-label widget · Alex" });
    for (const detail of ["Orbit", "example.com", "Currency converter", "dark", "business", "750 GBP → EUR",
      "Use our logo in the payroll view.", "alex@example.com"]) expect(message.text).toContain(detail);
  });
  it("allows a request without optional comments or a domain", async () => {
    expect(await requestWhiteLabel(config, inquiry({ comments:"", domain:"" }))).toEqual({ sent:true });
  });
  it("checks contact and widget fields and respects the contact limits", async () => {
    const invalid: Record<string, string>[] = [{email:"x"}, {company:" "}, {comments:"a".repeat(3001)}];
    for (const fields of invalid) {
      expect((await requestWhiteLabel(config, inquiry(fields))).sent).toBe(false);
    }
    expect((await requestWhiteLabel({...config, amount:0}, inquiry())).sent).toBe(false);
    mocks.limit.mockResolvedValueOnce(false);
    expect((await requestWhiteLabel(config, inquiry())).sent).toBe(false);
    expect(mocks.send).not.toHaveBeenCalled();
  });
  it("provides an email fallback when delivery fails", async () => {
    mocks.send.mockResolvedValueOnce({sent:false});
    expect(await requestWhiteLabel(config, inquiry())).toMatchObject({sent:false, fallback:"anshitraj@railor.xyz"});
  });
});
