import { redirect } from "next/navigation";
import { getSession } from "../../../lib/auth";
import { getEntitlement } from "../../../lib/entitlements";
import { detectRequestCountry } from "../../../lib/ip-country";
import { loadPricePage, productionConnectedSlugs } from "../../../lib/pricing";
import { FxTicker } from "../../../components/app/fx-ticker";
import { PriceCheckHeader, PriceHelpLinks, PriceModeTabs } from "../../../components/app/price-panels";
import { listSavedPairsWithAlerts } from "../../../lib/rate-alerts";
import { StablecoinQuote } from "../../../components/price/stablecoin-quote";
import { parseStablecoinProfile, stablecoinInitial } from "../../../lib/stablecoin-routes";
import { SwapQuote } from "../../../components/app/swap-quote";
import { GatewayCompare, GatewayLocked } from "../../../components/price/gateway-compare";
import styles from "../../../components/app/price-check.module.css";
import { onboardingPriceProfile } from "../../../lib/onboarding";
import { savedProviderSlug } from "../../../lib/saved-transfer";

export const dynamic = "force-dynamic";
export const metadata = { title: "Price check" };

export default async function PricesPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const session = await getSession();
  if (session && !session.organization) redirect("/welcome");
  const [params, detectedCountry] = await Promise.all([searchParams, detectRequestCountry()]);
  // A visitor without an account sees the same page; prices stay locked behind sign-in, as on the landing calculator.
  if (!session?.organization) return <GuestPrices params={params} detectedCountry={detectedCountry} />;
  const org = session.organization;
  const effectiveCountry = org.entityCountry ?? detectedCountry;
  if (params.mode === "gateways") {
    return (
      <div className={styles.page}>
        <div className={styles.pageIntro}>
          <PriceCheckHeader mode="app" />
          <PriceModeTabs mode="gateways" base="/app/prices" />
        </div>
        <GatewayCompare country={effectiveCountry} />
        <PriceHelpLinks mode="app" />
      </div>
    );
  }
  if (params.mode === "stablecoin") {
    return (
      <div className={styles.page}>
        <FxTicker />
        <div className={styles.pageIntro}>
          <PriceCheckHeader mode="app" />
          <PriceModeTabs mode="stablecoin" base="/app/prices" />
        </div>
        <StablecoinQuote initial={stablecoinInitial(params, parseStablecoinProfile(onboardingPriceProfile(org.building)))} />
        <PriceHelpLinks mode="app" />
      </div>
    );
  }
  const [page, connected, savedPairs, entitlement] = await Promise.all([loadPricePage(params, org.id, effectiveCountry, onboardingPriceProfile(org.building)), productionConnectedSlugs(org.id), listSavedPairsWithAlerts(org.id, session.user.id).catch(() => []), getEntitlement(org.id).catch(() => null)]);
  const initialProvider = savedProviderSlug(params.provider);

  return (
    <div className={styles.page}>
      <FxTicker />
      <div className={styles.pageIntro}>
        <PriceCheckHeader mode="app" />
        <PriceModeTabs mode="bank" base="/app/prices" />
      </div>
        <SwapQuote
          key={JSON.stringify([page.initial, initialProvider])}
          mode="app"
          basePath="/app/prices"
          currencies={page.currencies}
          initial={page.initial}
          initialResult={page.result}
          initialError={page.error}
          executable={page.executable}
          savedPairs={savedPairs}
          accountEmail={session.user.email}
          alertPlan={entitlement?.plan}
          initialProvider={initialProvider}
          connected={connected}
          entityCountry={effectiveCountry}
          detectedCountry={detectedCountry}
        />
      <PriceHelpLinks mode="app" />
    </div>
  );
}

async function GuestPrices({ params, detectedCountry }: { params: Record<string, string | undefined>; detectedCountry: string | null }) {
  if (params.mode === "gateways") {
    return (
      <div className={styles.page}>
        <div className={styles.pageIntro}>
          <PriceCheckHeader mode="public" guest />
          <PriceModeTabs mode="gateways" base="/app/prices" />
        </div>
        <GatewayLocked />
        <PriceHelpLinks mode="public" guest />
      </div>
    );
  }
  if (params.mode === "stablecoin") {
    return (
      <div className={styles.page}>
        <FxTicker />
        <div className={styles.pageIntro}>
          <PriceCheckHeader mode="public" guest />
          <PriceModeTabs mode="stablecoin" base="/app/prices" />
        </div>
        <StablecoinQuote initial={stablecoinInitial(params)} locked />
        <PriceHelpLinks mode="public" guest />
      </div>
    );
  }
  const page = await loadPricePage(params, null, detectedCountry, "personal");
  return (
    <div className={styles.page}>
      <FxTicker />
      <div className={styles.pageIntro}>
        <PriceCheckHeader mode="public" guest />
        <PriceModeTabs mode="bank" base="/app/prices" />
      </div>
      <SwapQuote
        mode="public"
        guest
        basePath="/app/prices"
        currencies={page.currencies}
        initial={page.initial}
        initialResult={page.result}
        initialError={page.error}
        executable={page.executable}
        connected={[]}
        entityCountry={detectedCountry}
        detectedCountry={detectedCountry}
        accountEmail={null}
      />
      <PriceHelpLinks mode="public" guest />
    </div>
  );
}
