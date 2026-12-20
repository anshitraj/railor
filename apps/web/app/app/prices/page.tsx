import { redirect } from "next/navigation";
import { getSession } from "../../../lib/auth";
import { workspacePricesPath } from "../../../lib/workspace-prices-path";
import { getEntitlement } from "../../../lib/entitlements";
import { detectRequestCountry } from "../../../lib/ip-country";
import { startPricePage, productionConnectedSlugs } from "../../../lib/pricing";
import { PriceCheckHeader, PriceHelpLinks } from "../../../components/app/price-panels";
import { listSavedPairsWithAlerts } from "../../../lib/rate-alerts";
import { PriceWorkspace } from "../../../components/price/price-workspace";
import { GatewayCompare, StablecoinQuote } from "../../../components/price/price-modes";
import { parseStablecoinProfile, stablecoinInitial } from "../../../lib/stablecoin-routes";
import { SwapQuote } from "../../../components/app/swap-quote";
import styles from "../../../components/app/price-check.module.css";
import { onboardingPriceProfile } from "../../../lib/onboarding";
import { savedProviderSlug } from "../../../lib/saved-transfer";

export const dynamic = "force-dynamic";
export const metadata = { title: "Compare transfers" };

export default async function PricesPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const [session, params] = await Promise.all([getSession(), searchParams]);
  if (!session) redirect(workspacePricesPath(params, "/prices"));
  if (!session.organization) redirect("/welcome");
  const org = session.organization;
  if (params.mode === "gateways") {
    return (
      <div className={styles.page}>
        <PriceCheckHeader mode="app" />
        <GatewayCompare basePath="/app/prices" country={org.entityCountry ?? await detectRequestCountry()} />
        <PriceHelpLinks mode="app" />
      </div>
    );
  }
  if (params.mode === "stablecoin") {
    return (
      <div className={styles.page}>
        <PriceCheckHeader mode="app" />
        <StablecoinQuote basePath="/app/prices" initial={stablecoinInitial(params, parseStablecoinProfile(onboardingPriceProfile(org.building)))} />
        <PriceHelpLinks mode="app" />
      </div>
    );
  }
  const detectedCountry = await detectRequestCountry();
  const effectiveCountry = org.entityCountry ?? detectedCountry;
  const [page, connected, savedPairs, entitlement] = await Promise.all([
    startPricePage(params, org.id, effectiveCountry, onboardingPriceProfile(org.building), { converter: true }),
    productionConnectedSlugs(org.id),
    listSavedPairsWithAlerts(org.id, session.user.id).catch(() => undefined),
    getEntitlement(org.id).catch(() => null),
  ]);
  const initialProvider = savedProviderSlug(params.provider);

  return (
    <div className={styles.page}>
      <PriceCheckHeader mode="app" />
      <PriceWorkspace base="/app/prices" country={effectiveCountry} stablecoin={stablecoinInitial({}, parseStablecoinProfile(onboardingPriceProfile(org.building)))}>
        <SwapQuote
          key={JSON.stringify([page.initial, initialProvider])}
          mode="app"
          basePath="/app/prices"
          currencies={page.currencies}
          initial={page.initial}
          initialQuote={page.quote} initialPrices={page.firstPrices} initialBanks={page.initialBanks}
          executable={page.executable}
          savedPairs={savedPairs}
          accountEmail={session.user.email}
          alertPlan={entitlement?.plan}
          initialProvider={initialProvider}
          connected={connected}
          entityCountry={effectiveCountry}
          detectedCountry={detectedCountry}
        />
      </PriceWorkspace>
      <PriceHelpLinks mode="app" />
    </div>
  );
}
