import { priceParams, validRoute } from "./fx-insights";
import { savedProviderSlug } from "./saved-transfer";

/** A text alternative must describe exactly the transfer in the HTML.
 * Never guess a country, silently drop a payment method or echo tracking data. */
export function priceReaderRequest(query: URLSearchParams) {
  const profile = query.get("profile");
  if (profile !== "personal" && profile !== "business") return;
  const route = { from: query.get("from") ?? "", to: query.get("to") ?? "", amount: Number(query.get("amount")) };
  if (!validRoute(route)) return;
  const expected = priceParams(route, profile);
  expected.set("market", "1");
  if (query.has("provider")) {
    const provider = savedProviderSlug(query.get("provider"));
    if (!provider) return;
    expected.set("provider", provider);
  }
  for (const key of query.keys()) if (!expected.has(key)) return;
  for (const [key, value] of expected) {
    if (query.getAll(key).length !== 1 || query.get(key) !== value) return;
  }
  return { route, profile, provider: expected.get("provider"), query: expected } as const;
}
