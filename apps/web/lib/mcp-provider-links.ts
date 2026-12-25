import { goHref } from "./provider-go";
import { siteOrigin } from "./seo";

/**
 * Gives each priced provider in an MCP answer a link through Railor's hand-off page. That page works out the
 * destination, applies a partner link where Railor has one and tells the visitor so. This module knows nothing
 * about which providers pay: every provider with a known site gets the same link, after the order is settled.
 */
const NOTE = "provider_url opens the provider through Railor, which may earn a commission if someone signs up. Prices and their order never depend on it.";

type Transfer = { from: string; to: string; amount: number };
type Row = Record<string, unknown>;
const isRow = (value: unknown): value is Row => typeof value === "object" && value !== null && !Array.isArray(value);

function transferOf(result: Row): Transfer | null {
  const { source_currency: from, destination_currency: to, amount } = result;
  return typeof from === "string" && typeof to === "string" && typeof amount === "number" ? { from, to, amount } : null;
}

export function withProviderLinks(tool: string, result: unknown): unknown {
  if (!isRow(result) || (tool !== "compare_prices" && tool !== "check_provider_price")) return result;
  const transfer = transferOf(result);
  if (!transfer) return result;
  let linked = false;
  const link = (row: Row, slug: unknown): Row => {
    // A provider this customer cannot use gets no link.
    const href = typeof slug === "string" && row.eligibility !== "not_supported" ? goHref(slug, transfer, "mcp") : null;
    if (!href) return row;
    linked = true;
    return { ...row, provider_url: siteOrigin() + href };
  };
  const answer = { ...result };
  if (tool === "check_provider_price") {
    if (isRow(answer.price)) answer.price = link(answer.price, answer.provider);
  } else {
    for (const list of ["prices", "published_prices", "references"]) {
      const rows = answer[list];
      if (Array.isArray(rows)) answer[list] = rows.map((row) => isRow(row) ? link(row, row.provider) : row);
    }
  }
  return linked ? { ...answer, provider_url_note: NOTE } : answer;
}
