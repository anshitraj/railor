import { beforeEach, describe, expect, it, vi } from "vitest";

const sendMail = vi.fn(async (_message: Record<string, unknown>) => ({ sent: true }) as { sent: boolean });
const consumeLimit = vi.fn(async () => true);
vi.mock("next/headers", () => ({ headers: async () => new Headers({ "x-forwarded-for": "1.2.3.4" }) }));
vi.mock("../../../lib/auth", () => ({ getSession: async () => null }));
vi.mock("../../../lib/mail", () => ({ sendMail }));
vi.mock("../../../lib/rate-limit", () => ({ consumeLimit, requestIdentityFromHeaders: () => "1.2.3.4" }));
vi.mock("../../../lib/security", () => ({ contactEmail: () => null }));

const { sendContactMessage } = await import("./actions");

const form = (fields: Record<string, string>) => {
  const data = new FormData();
  for (const [key, value] of Object.entries({ topic: "payments", email: "someone@example.com", name: "A\nB", message: "I was charged twice yesterday.", ...fields })) data.set(key, value);
  return data;
};

describe("contact form", () => {
  beforeEach(() => { sendMail.mockClear(); consumeLimit.mockClear(); consumeLimit.mockResolvedValue(true); });

  it("mails the owner, with the visitor as the reply address", async () => {
    expect(await sendContactMessage({ sent: false }, form({}))).toEqual({ sent: true });
    expect(sendMail).toHaveBeenCalledWith(expect.objectContaining({
      to: "anshitraj@railor.xyz",
      replyTo: "someone@example.com",
      subject: "Railor contact · Payment or refund · A B",
    }));
    expect(String(sendMail.mock.calls[0]![0].text)).toContain("I was charged twice yesterday.");
  });

  it("sends nothing for a bad address, a short message or a script", async () => {
    expect((await sendContactMessage({ sent: false }, form({ email: "nope" }))).error).toMatch(/email address/);
    expect((await sendContactMessage({ sent: false }, form({ message: "hi" }))).error).toMatch(/10 characters/);
    expect(await sendContactMessage({ sent: false }, form({ website: "http://spam.example" }))).toEqual({ sent: true });
    expect(sendMail).not.toHaveBeenCalled();
  });

  it("gives the inbox to write to when it cannot deliver", async () => {
    sendMail.mockResolvedValueOnce({ sent: false });
    expect(await sendContactMessage({ sent: false }, form({}))).toMatchObject({ sent: false, fallback: "anshitraj@railor.xyz" });
    consumeLimit.mockResolvedValue(false);
    expect((await sendContactMessage({ sent: false }, form({}))).error).toMatch(/Too many/);
    expect(sendMail).toHaveBeenCalledTimes(1);
  });
});
