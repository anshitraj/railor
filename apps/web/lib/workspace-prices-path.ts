import { publicToolHref } from "./public-tools";

export type PriceSearchParams = Record<string, string | string[] | undefined>;

/** Keep shared transfer details when entering the workspace from /app or /prices. */
export function workspacePricesPath(params: PriceSearchParams, base: "/prices" | "/app/prices" = "/app/prices") {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (typeof value === "string") query.append(key, value);
    else value?.forEach(item => query.append(key, item));
  }
  if (base === "/prices") return publicToolHref("/app/prices", query.toString()) ?? base;
  return query.size ? base + "?" + query : base;
}
