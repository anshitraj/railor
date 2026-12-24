import { notFound, redirect } from "next/navigation";
import { JsonLd } from "../../../../components/seo/json-ld";
import { priceParams } from "../../../../lib/fx-insights";
import { isBusinessReference } from "../../../../lib/fx-quotes";
import { priceCollectedLabel, providerIdentity } from "../../../../lib/price-display";
import { priceExamples } from "../../../../lib/public-price-examples";
import { publicToolQuote } from "../../../../lib/public-tool-quote";
import { absoluteUrl, pageMetadata } from "../../../../lib/seo";
import { webPageJsonLd } from "../../../../lib/seo-schema";

export const dynamic = "force-dynamic";
type Params = Promise<{ example: string }>;
type Query = Record<string, string | string[] | undefined>;

async function exampleDetails(params: Params) {
  const { example } = await params;
  const info = priceExamples.find(item => item.slug === example);
  if (!info) notFound();
  const { country, to, profile } = info;
  const route = { from: "USD", to, amount: 1000 };
  const query = priceParams(route, profile);
  query.set("market", "1");
  const title = profile === "business"
    ? `Pay a supplier in ${country} from the US · $1,000 USD to ${to}`
    : `Send $1,000 from the US to ${country} · USD to ${to}`;
  const description = `Check Railor's current ${profile} transfer prices from the United States to ${country}. Compare recipient amounts, fees, payment methods and collection times.`;
  return { info, route, query, title, description, path: "/prices/" + example };
}

export async function generateMetadata({ params }: { params: Params }) {
  const { query, title, description, path } = await exampleDetails(params);
  return {
    ...pageMetadata({ title, description, path }),
    alternates: { canonical: absoluteUrl(path), types: { "text/markdown": absoluteUrl("/markdown/prices.md") + "?" + query } },
  };
}

export default async function TransferPrice({ params, searchParams }: { params: Params; searchParams: Promise<Query> }) {
  const { info, route, query, title, description, path } = await exampleDetails(params);
  // An edited link belongs in the full calculator. Do not answer it with the sample amount.
  const changes = await searchParams;
  let edited = false;
  for (const key of [...query.keys(), "paymentMethod", "provider", "mode"]) {
    const value = changes[key];
    if (value === undefined) continue;
    if (typeof value !== "string") notFound();
    if (value !== query.get(key)) { query.set(key, value); edited = true; }
  }
  if (edited) redirect("/prices?" + query);
  const check = await publicToolQuote(route, info.profile);
  const rows = check?.data.rows.filter(row => row.basis === "live_public" && row.source?.label
    && row.feeAmount != null && row.feeCurrency && row.recipientAmount != null) ?? [];
  const compare = "/prices?" + query;
  return <article className="mx-auto max-w-4xl py-4 text-[var(--color-ink)] sm:py-8">
    <JsonLd data={webPageJsonLd({ name: title, path, description })} />
    <p className="text-sm font-medium">Railor · {info.profile === "personal" ? "Personal transfer" : "Business payment for services"}</p>
    <h1 className="mt-3 text-3xl font-semibold tracking-tight sm:text-5xl">{title}</h1>
    <p className="mt-4 leading-relaxed">You send 1,000 USD from the United States. The recipient gets {info.to} in {info.country}.
      {" "}Each amount below includes the listed fee. Compare the same payment methods and confirm the final price with the provider.</p>
    <div className="my-6 flex flex-wrap gap-4 text-sm font-medium">
      <a className="underline underline-offset-4" href={compare}>Change amount or provider</a>
      <a className="underline underline-offset-4" href={path}>Refresh prices</a>
      <a className="underline underline-offset-4" href={"/markdown/prices.md?" + query}>Text version</a>
    </div>
    {!rows.length && <p role="status">{check ? "No complete public payout is available for this transfer." : "The price check is temporarily unavailable. Try again shortly."}</p>}
    {check && rows.map(row => {
      const reference = isBusinessReference(row, check.data.input, check.now);
      return <section className="border-t border-[var(--color-line)] py-5" key={row.providerSlug}>
        <h2 className="text-xl font-semibold">{row.providerName}</h2>
        <p className="mt-1 text-sm">{reference
          ? "Public reference · Business eligibility is unconfirmed. Excluded from rankings and alerts."
          : "Public quote · Confirm account eligibility before sending."}</p>
        <dl className="my-4 grid gap-3 sm:grid-cols-3">
          <div><dt className="text-sm">Recipient payout</dt><dd className="text-lg font-semibold tabular-nums">{row.recipientAmount!.toLocaleString("en-US", { maximumFractionDigits: 2 })} {info.to}</dd></div>
          <div><dt className="text-sm">Transfer fee</dt><dd className="text-lg tabular-nums">{row.feeAmount} {row.feeCurrency}</dd></div>
          <div><dt className="text-sm">Pay in → Pay out</dt><dd>{(row.observedMethods?.payIn ?? row.fundingLabel ?? "Unconfirmed").replaceAll("_", " ")} → {(row.observedMethods?.payOut ?? "Unconfirmed").replaceAll("_", " ")}</dd></div>
        </dl>
        <p className="text-sm">Source · {row.source?.url?.startsWith("https://")
          ? <a href={row.source.url} rel="noopener noreferrer" className="underline">{row.source.label}</a>
          : row.source?.label} · <time dateTime={row.observedAt}>{priceCollectedLabel(row)}</time></p>
        {row.expiresAt && <p className="text-sm">Expires <time dateTime={row.expiresAt}>{new Date(row.expiresAt).toUTCString()}</time></p>}
        <a className="mt-3 inline-block text-sm font-medium underline underline-offset-4" href={compare + "&provider=" + encodeURIComponent(providerIdentity(row.providerSlug))}>Check {row.providerName} details</a>
      </section>;
    })}
    <p className="mt-4 border-t border-[var(--color-line)] pt-5 text-sm">Prices can change after collection. Check the timestamp before relying on a saved result.
      {" "}<a className="underline" href="/docs/pricing">How Railor compares prices</a></p>
  </article>;
}
