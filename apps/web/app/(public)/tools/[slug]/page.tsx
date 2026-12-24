import { notFound } from "next/navigation";
import { ToolPreview } from "../../../../components/marketing/tools/tool-preview";
import { TransferCheck } from "../../../../components/app/transfer-check";
import { getSession } from "../../../../lib/auth";
import { widgetStartingConfig } from "../../../../lib/comparison-widget";
import { isPreviewSlug, previews } from "../../../../lib/public-tool-catalog";
import { getReferenceOptions } from "../../../../lib/reference";
import { pageMetadata } from "../../../../lib/seo";
import { publicToolQuote } from "../../../../lib/public-tool-quote";

type Params = Promise<{ slug: string }>;
type Search = Record<string, string | string[] | undefined>;

export async function generateMetadata({ params }: { params: Params }) {
  const { slug } = await params;
  if (!isPreviewSlug(slug)) notFound();
  const tool = previews[slug];
  return pageMetadata({ title: tool.name, description: tool.description, path: "/tools/" + slug });
}

async function TransferPreview({ query }: { query: Search }) {
  const { countries, currencies } = await getReferenceOptions();
  const currency = currencies.find(c => c.value === query.currency)?.value ?? "USD";
  const amount = typeof query.amount === "string" && /^\d{1,8}(\.\d{1,2})?$/.test(query.amount) ? query.amount : "1000";
  return <TransferCheck preview countries={countries} currencies={currencies}
    proposal={{ documentType: "quote", amount, currency, recipientCurrency: currency === "EUR" ? "USD" : "EUR" }} />;
}

export default async function PublicTool({ params, searchParams }: { params: Params; searchParams: Promise<Search> }) {
  const { slug } = await params;
  if (!isPreviewSlug(slug)) notFound();
  const [session, query] = await Promise.all([getSession(), searchParams]);
  const initial = widgetStartingConfig({ ...query, layout: slug === "fx-widget" ? query.layout ?? "chart" : "chart" });
  const initialPublicQuote = slug === "pricing-intelligence" || slug === "fx-monitor"
    ? await publicToolQuote(initial) : undefined;
  return <ToolPreview key={slug + JSON.stringify(initial)} slug={slug} signedIn={!!session} initial={initial}
    initialPublicQuote={initialPublicQuote}>
    {slug === "transfer-check" && <TransferPreview query={query} />}
  </ToolPreview>;
}
