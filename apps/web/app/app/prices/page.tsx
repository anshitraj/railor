import { redirect } from "next/navigation";
import { getSession } from "../../../lib/auth";
import { getEntitlement } from "../../../lib/entitlements";
import { detectRequestCountry } from "../../../lib/ip-country";
import { startPricePage, productionConnectedSlugs } from "../../../lib/pricing";
import { PriceCheckHeader, PriceHelpLinks } from "../../../components/app/price-panels";
import { listSavedPairsWithAlerts } from "../../../lib/rate-alerts";
import { GatewayLocked } from "../../../components/price/gateway-locked";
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
  const [session, params, detectedCountry] = await Promise.all([getSession(), searchParams, detectRequestCountry()]);
  if (session && !session.organization) redirect("/welcome");
  // A visitor without an account sees the same page; prices stay locked behind sign-in, as on the landing calculator.
  if (!session?.organization) return <GuestPrices params={params} detectedCountry={detectedCountry} />;
  const org = session.organization;
  const effectiveCountry = org.entityCountry ?? detectedCountry;
  if (params.mode === "gateways") {
    return (
      <div className={styles.page}>
        <PriceCheckHeader mode="app" />
        <GatewayCompare basePath="/app/prices" country={effectiveCountry} />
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

async function GuestPrices({ params, detectedCountry }: { params: Record<string, string | undefined>; detectedCountry: string | null }) {
  if (params.mode === "gateways") {
    return (
      <div className={styles.page}>
        <PriceCheckHeader mode="public" guest />
        <GatewayLocked basePath="/app/prices" />
        <PriceHelpLinks mode="public" guest />
      </div>
    );
  }
  if (params.mode === "stablecoin") {
    return (
      <div className={styles.page}>
        <PriceCheckHeader mode="public" guest />
        <StablecoinQuote basePath="/app/prices" initial={stablecoinInitial(params)} locked />
        <PriceHelpLinks mode="public" guest />
      </div>
    );
  }
  const page = await startPricePage(params, null, detectedCountry, "personal", { converter: true });
  return (
    <div className={styles.page}>
      <PriceCheckHeader mode="public" guest />
      <PriceWorkspace base="/app/prices" country={detectedCountry} stablecoin={stablecoinInitial({})} lockedGateway={<GatewayLocked basePath="/app/prices" />}>
        <SwapQuote
          key={JSON.stringify(page.initial)}
          mode="public"
          guest
          basePath="/app/prices"
          currencies={page.currencies}
          initial={page.initial}
          initialQuote={page.quote} initialPrices={page.firstPrices} initialBanks={page.initialBanks}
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
