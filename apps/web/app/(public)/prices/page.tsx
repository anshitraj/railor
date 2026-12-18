import { getSession } from "../../../lib/auth";
import { getEntitlement } from "../../../lib/entitlements";
import { listSavedPairs } from "../../../lib/saved-pairs";
import { detectRequestCountry } from "../../../lib/ip-country";
import { startPricePage } from "../../../lib/pricing";
import { PriceCheckHeader, PriceHelpLinks } from "../../../components/app/price-panels";
import { GatewayLocked } from "../../../components/price/gateway-locked";
import { PriceWorkspace } from "../../../components/price/price-workspace";
import { GatewayCompare, StablecoinQuote } from "../../../components/price/price-modes";
import { stablecoinInitial } from "../../../lib/stablecoin-routes";
import { SwapQuote } from "../../../components/app/swap-quote";
import { JsonLd } from "../../../components/seo/json-ld";
import { pageMetadata } from "../../../lib/seo";
import { breadcrumbJsonLd, webPageJsonLd } from "../../../lib/seo-schema";
import styles from "../../../components/app/price-check.module.css";
import { COUNTRY_PAGE_COUNT } from "../../../lib/coverage-counts";

export const dynamic = "force-dynamic";
export const metadata = pageMetadata({ markdown: true,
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
        <PriceCheckHeader mode="public" guest={!session} />
        {session ? <GatewayCompare country={effectiveCountry} /> : <GatewayLocked />}
        <PriceHelpLinks mode="public" guest={!session} />
      </div>
    );
  }
  // Stablecoin exchange quotes use their own access rules.
  if (params.mode === "stablecoin") {
    return (
      <div className={styles.page}>
        <PriceCheckHeader mode="public" guest={!session} />
        <StablecoinQuote initial={stablecoinInitial(params)} locked={!session} />
        <PriceHelpLinks mode="public" guest={!session} />
      </div>
    );
  }
  const [page, entitlement, savedPairs] = await Promise.all([
    startPricePage(params, null, effectiveCountry, session ? "business" : "personal", { converter: true }),
    session?.organization ? getEntitlement(session.organization.id).catch(() => null) : null,
    session?.organization ? listSavedPairs(session.organization.id)
      .then(pairs => pairs.filter(pair => pair.provider && !pair.fxMonitor)).catch(() => undefined) : undefined,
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
      <PriceCheckHeader mode="public" guest={!session} />
      <PriceWorkspace base="/prices" country={effectiveCountry} stablecoin={stablecoinInitial({})} lockedGateway={!session ? <GatewayLocked /> : undefined}>
        <SwapQuote
          key={JSON.stringify(page.initial)}
          mode="public"
          guest={!session}
          basePath="/prices"
          currencies={page.currencies}
          initial={page.initial}
          initialQuote={page.quote} initialPrices={page.firstPrices} initialBanks={page.initialBanks}
          executable={page.executable}
          connected={[]}
          savedPairs={savedPairs}
          entityCountry={effectiveCountry}
          detectedCountry={detectedCountry}
          accountEmail={session?.user.email ?? null}
          alertPlan={entitlement?.plan}
        />
      </PriceWorkspace>
      <PriceHelpLinks mode="public" guest={!session} />
    </div>
  );
}
