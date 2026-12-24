import { describe, expect, it, vi } from "vitest";
import HomePage from "./page";

const { migrate, quote } = vi.hoisted(() => ({ migrate: vi.fn(), quote: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@railor/database", async importOriginal => ({
  ...await importOriginal<typeof import("@railor/database")>(), ensureMigrated: migrate,
}));
vi.mock("../lib/pricing", () => ({ loadPricePage: quote }));
vi.mock("next/navigation", () => ({ redirect: (path: string) => { throw new Error(path); } }));

describe("transfer links opened on the homepage", () => {
  it("hands off the public inputs before running the homepage price check", async () => {
    const transfer = {
      from: "USD", to: "INR", amount: "1250", country: "US", destinationCountry: "IN",
      profile: "business", direction: "send", purpose: "services", market: "1",
      provider: "test-bank", paymentMethod: "local_bank",
    };
    const params = { ...transfer, token: "synthetic", _rsc: "ignored", workspace: "private" };
    await expect(HomePage({ searchParams: Promise.resolve(params) })).rejects.toEqual(
      new Error("/prices?" + new URLSearchParams(transfer)),
    );
    expect(migrate).not.toHaveBeenCalled();
    expect(quote).not.toHaveBeenCalled();
  });
});
