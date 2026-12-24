import { markdownCatalog, markdownIndex, renderDocument } from "../../../lib/public-markdown";
import { absoluteUrl } from "../../../lib/seo";
import { priceReaderRequest } from "../../../lib/price-reader";
import { providerIdentity } from "../../../lib/price-display";
import { isBusinessReference } from "../../../lib/fx-quotes";

async function readPrices(query: URLSearchParams) {
  const headers = {
    "Content-Type": "text/markdown; charset=utf-8",
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
  };
  const request = priceReaderRequest(query);
  if (!request) return new Response("Unsupported transfer details. See /markdown/prices.md for examples.", { status: 400, headers });
  const { route, provider, profile } = request;
  const { publicToolQuote } = await import("../../../lib/public-tool-quote");
  const snapshot = await publicToolQuote(route, profile);
  if (!snapshot) return new Response("No current check available. Retry later.", { status: 503, headers });
  const { data, now } = snapshot;
  const lines = [
    `# Railor · ${profile} transfer`,
    `Send ${route.amount} ${route.from} from ${request.query.get("country")} to ${request.query.get("destinationCountry")} in ${route.to} for ${request.query.get("purpose")}.`,
    `[Open comparison](${absoluteUrl("/prices")}?${request.query})`,
    "These public estimates require confirmation with the provider. Compare only matching payment methods.",
  ];
  const rows = data.rows.filter(row => (!provider || providerIdentity(row.providerSlug) === provider)
    && row.basis === "live_public" && row.source?.label && row.feeAmount != null && row.feeCurrency);
  for (const row of rows.slice(0, 8)) {
    const reference = isBusinessReference(row, data.input, now);
    lines.push("", `## ${row.providerName}`,
      reference ? "Public reference. Business eligibility unconfirmed. Excluded from rankings." : "Public estimate.",
      `Recipient payout: ${row.recipientAmount} ${route.to}. Fee: ${row.feeAmount} ${row.feeCurrency}.`,
      `Pay in: ${row.observedMethods?.payIn ?? row.fundingLabel ?? "unconfirmed"}. Pay out: ${row.observedMethods?.payOut ?? "unconfirmed"}.`,
      `Source: ${row.source!.label}. Collected: ${row.observedAt}.`,
      ...(row.expiresAt ? [`Expires: ${row.expiresAt}.`] : []));
  }
  if (!rows.length) lines.push("", "No matching complete public payout is available. Do not infer a price.");
  return new Response(lines.join("\n\n"), { headers });
}

export async function GET(_request: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const { path } = await params;
  const key = "/markdown/" + path.join("/");
  const url = new URL(_request.url);
  if (key === "/markdown/prices.md" && url.search) return readPrices(url.searchParams);
  const doc = markdownCatalog.get(key);
  if (!doc && key !== "/markdown/index.md") return new Response("Unknown public document", { status: 404 });
  return new Response(doc ? renderDocument(doc) : markdownIndex(), {
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
      "Cache-Control": "public, max-age=3600, s-maxage=3600",
      "Access-Control-Allow-Origin": "*",
      "X-Content-Type-Options": "nosniff",
      ...(doc ? { Link: `<${absoluteUrl(doc.path)}>; rel="canonical"` } : {}),
    },
  });
}
