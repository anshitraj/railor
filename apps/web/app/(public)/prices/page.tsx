import { redirect } from "next/navigation";
import { getSession } from "../../../lib/auth";
import { workspacePricesPath } from "../../../lib/workspace-prices-path";
import { detectRequestCountry } from "../../../lib/ip-country";
import { startPricePage } from "../../../lib/pricing";
import { PriceCheckHeader, PriceHelpLinks } from "../../../components/app/price-panels";
import { GatewayCompare, StablecoinQuote } from "../../../components/price/price-modes";
import { stablecoinInitial } from "../../../lib/stablecoin-routes";
import { savedProviderSlug } from "../../../lib/saved-transfer";
import { PriceWorkspace } from "../../../components/price/price-workspace";
import { SwapQuote } from "../../../components/app/swap-quote";
import { JsonLd } from "../../../components/seo/json-ld";
import { absoluteUrl, pageMetadata } from "../../../lib/seo";
import { priceReaderRequest } from "../../../lib/price-reader";
import { breadcrumbJsonLd, webPageJsonLd } from "../../../lib/seo-schema";
import styles from "../../../components/app/price-check.module.css";
import { COUNTRY_PAGE_COUNT } from "../../../lib/coverage-counts";

export const dynamic = "force-dynamic";
const pageInfo = {
  title: "Compare International Money Transfer & Stablecoin Prices",
  description: `Compare live exchange rates, transfer fees and payout speeds across ${COUNTRY_PAGE_COUNT} countries — live provider calculators, 240+ fee schedules and 32 crypto exchanges.`,
  path: "/prices",
};

export async function generateMetadata({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const meta = pageMetadata({ ...pageInfo, markdown: !Object.keys(params).length });
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (typeof value !== "string") return meta;
    query.set(key, value);
  }
  const reader = priceReaderRequest(query);
  if (!reader) return meta;
  return { ...meta, alternates: { ...meta.alternates, types: {
    "text/markdown": absoluteUrl("/markdown/prices.md") + "?" + reader.query,
  } } };
}

export default async function PublicPricesPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const [session, params] = await Promise.all([getSession(), searchParams]);
  if (session) redirect(workspacePricesPath(params));

  if (params.mode === "gateways") {
    return (
      <div className={styles.page}>
        <PriceCheckHeader mode="public" guest />
        <GatewayCompare country={await detectRequestCountry()} />
        <PriceHelpLinks mode="public" guest />
      </div>
    );
  }
  // Stablecoin exchange quotes use their own access rules.
  if (params.mode === "stablecoin") {
    return (
      <div className={styles.page}>
        <PriceCheckHeader mode="public" guest />
        <StablecoinQuote initial={stablecoinInitial(params)} locked />
        <PriceHelpLinks mode="public" guest />
      </div>
    );
  }
  const detectedCountry = await detectRequestCountry();
  const page = await startPricePage(params, null, detectedCountry, "personal", { converter: true });
  // Resolve a public comparison once, including a provider selected by URL.
  // React's streamed Suspense replacements require JS to become visible.
  const snapshot = { ...await page.quote, renderedAt: Date.now() };

  return (
    <div className={styles.page}>
      <JsonLd data={[
        webPageJsonLd({
          name: "Compare International Money Transfer & Stablecoin Prices",
          description: `Compare live exchange rates, transfer fees and payout speeds across ${COUNTRY_PAGE_COUNT} countries — live provider calculators, 240+ fee schedules and 32 crypto exchanges.`,
          path: "/prices",
        }),
        breadcrumbJsonLd([{ name: "Railor", path: "/" }, { name: "Prices", path: "/prices" }]),
      ]} />
      <PriceCheckHeader mode="public" guest />
      <PriceWorkspace base="/prices" country={detectedCountry} stablecoin={stablecoinInitial({})} lockedStablecoin>
        <SwapQuote
          key={JSON.stringify([page.initial, params.provider])}
          initialProvider={savedProviderSlug(params.provider)}
          mode="public"
          guest
          basePath="/prices"
          currencies={page.currencies}
          initial={page.initial}
          initialQuote={snapshot} initialBanks={page.initialBanks}
          executable={page.executable}
          connected={[]}
          entityCountry={detectedCountry}
          detectedCountry={detectedCountry}
          accountEmail={null}
        />
      </PriceWorkspace>
      <PriceHelpLinks mode="public" guest />
    </div>
  );
}
