import { expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { StablecoinQuote } from "./stablecoin-quote";

const response = vi.hoisted(() => ({ locked: true, exchanges: [] }));
vi.mock("./stablecoin-inr", async importOriginal => ({
  ...await importOriginal<typeof import("./stablecoin-inr")>(),
  useExchangeQuotes: () => ({ data: response, loading: false, retry: vi.fn() }),
}));

it("avoids a login loop on a workspace mismatch and unlocks a stale guest page after sign-in", () => {
  const initial = { asset: "USDT", network: "ethereum", destination: "INR", amount: 1000 } as const;
  const workspace = renderToStaticMarkup(<StablecoinQuote initial={initial} basePath="/app/prices" />);
  expect(workspace).toContain("Retry exchange prices");
  expect(workspace).not.toContain("/login");
  response.locked = false;
  const publicPage = renderToStaticMarkup(<StablecoinQuote initial={initial} locked />);
  expect(publicPage).not.toContain("Sign in to see");
});
