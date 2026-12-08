import { getSession } from "../../../lib/auth";
import { getEntitlement } from "../../../lib/entitlements";
import { detectRequestCountry } from "../../../lib/ip-country";
import { loadPricePage } from "../../../lib/pricing";
import { FxTicker } from "../../../components/app/fx-ticker";
import { PriceCheckHeader, PriceHelpLinks, PriceModeTabs } from "../../../components/app/price-panels";
import { StablecoinQuote } from "../../../components/price/stablecoin-quote";
import { stablecoinInitial } from "../../../lib/stablecoin-routes";
import { SwapQuote } from "../../../components/app/swap-quote";
import { GatewayCompare, GatewayLocked } from "../../../components/price/gateway-compare";
import { JsonLd } from "../../../components/seo/json-ld";
import { pageMetadata } from "../../../lib/seo";
import { breadcrumbJsonLd, webPageJsonLd } from "../../../lib/seo-schema";
import styles from "../../../components/app/price-check.module.css";
import { COUNTRY_PAGE_COUNT } from "../../../lib/coverage-counts";

export const dynamic = "force-dynamic";
export const metadata = pageMetadata({
  title: "Compare International Money Transfer & Stablecoin Prices",
  description: `Compare live exchange rates, transfer fees and payout speeds across ${COUNTRY_PAGE_COUNT} countries — live provider calculators, 240+ fee schedules and 32 crypto exchanges.`,
  path: "/prices",
});

export default async function PublicPricesPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const [session, params, detectedCountry] = await Promise.all([getSession(), searchParams, detectRequestCountry()]);
  const effectiveCountry = session?.organization?.entityCountry ?? detectedCountry;
  if (params.mode === "gateways") {
    return (
      <div className={styles.page}>
        <div className={styles.pageIntro}>
          <PriceCheckHeader mode="public" guest={!session} />
          <PriceModeTabs mode="gateways" base="/prices" />
        </div>
        {session ? <GatewayCompare country={effectiveCountry} /> : <GatewayLocked />}
        <PriceHelpLinks mode="public" guest={!session} />
      </div>
    );
  }
  // Stablecoin exchange quotes use their own access rules.
  if (params.mode === "stablecoin") {
    return (
      <div className={styles.page}>
        <FxTicker />
        <div className={styles.pageIntro}>
          <PriceCheckHeader mode="public" guest={!session} />
          <PriceModeTabs mode="stablecoin" base="/prices" />
        </div>
        <StablecoinQuote initial={stablecoinInitial(params)} locked={!session} />
        <PriceHelpLinks mode="public" guest={!session} />
      </div>
    );
  }
  const [page, entitlement] = await Promise.all([
    loadPricePage(params, null, effectiveCountry, session ? "business" : "personal"),
    session?.organization ? getEntitlement(session.organization.id).catch(() => null) : null,
  ]);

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
      <FxTicker />
      <div className={styles.pageIntro}>
        <PriceCheckHeader mode="public" guest={!session} />
        <PriceModeTabs mode="bank" base="/prices" />
      </div>
      <SwapQuote
        mode="public"
        guest={!session}
        basePath="/prices"
        currencies={page.currencies}
        initial={page.initial}
        initialResult={page.result}
        initialError={page.error}
        executable={page.executable}
        connected={[]}
        entityCountry={effectiveCountry}
        detectedCountry={detectedCountry}
        accountEmail={session?.user.email ?? null}
        alertPlan={entitlement?.plan}
      />
      <PriceHelpLinks mode="public" guest={!session} />
    </div>
  );
}
