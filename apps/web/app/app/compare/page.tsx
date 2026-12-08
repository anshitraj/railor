import { fxTicker, loadProviderSummaries, loadReferenceData } from "@railor/core";
import { getSession } from "../../../lib/auth";
import { PRESET_COMPARISONS } from "../../../lib/compare-presets";
import { RouteComparisonBoard } from "../../../components/app/route-comparison-board";
import { requireSignedIn } from "../../../lib/sign-in-gate";
import { CompareTypeTabs } from "../../../components/app/compare-type-tabs";
import { GatewayMatchupBoard } from "../../../components/price/gateway-matchup-board";
import { gatewayCompany, POPULAR_MATCHUPS } from "../../../lib/gateway-matchup";

export const dynamic = "force-dynamic";
export const metadata = { title: "Compare providers" };

export default async function ComparePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireSignedIn((await searchParams).type === "gateways" ? "/app/compare?type=gateways" : "/app/compare");
  const params = await searchParams;
  if (params.type === "gateways") {
    const known = (value: string | string[] | undefined) => (typeof value === "string" && gatewayCompany(value) ? value : null);
    const first = known(params.a) ?? POPULAR_MATCHUPS[0]![0];
    const second = known(params.b);
    return (
      <div className="flex flex-col gap-5">
        <CompareTypeTabs type="gateways" />
        <header className="flex flex-col gap-1">
          <h1 className="text-[26px] font-bold tracking-tight">Compare payment gateways</h1>
          <p className="text-[14px] text-[var(--color-muted)]">What each takes from a payment, when the money arrives, and which businesses it refuses.</p>
        </header>
        <GatewayMatchupBoard initial={[first, second && second !== first ? second : POPULAR_MATCHUPS.find(([a]) => a === first)?.[1] ?? (first === "razorpay" ? "cashfree" : "razorpay")]} />
      </div>
    );
  }
  const [summaries, reference, session, tickers] = await Promise.all([
    loadProviderSummaries(),
    loadReferenceData(),
    getSession(),
    Promise.race([
      fxTicker(PRESET_COMPARISONS.map((preset) => [preset.from, preset.to] as [string, string])),
      new Promise<[]>((resolve) => setTimeout(() => resolve([]), 2500)),
    ]).catch(() => []),
  ]);
  const initialRates: Record<string, number> = {};
  for (const ticker of tickers) {
    initialRates[`${ticker.from}:${ticker.to}`] = ticker.rate;
  }
  const providers = summaries.filter(provider => !provider.isDemo)
    .map(({ slug, name, category, description, products, countryCount, currencyCount }) => ({
      value: slug,
      label: name,
      category,
      description: description ?? null,
      products,
      countryCount,
      currencyCount,
    }))
    .sort((a, b) => a.label.localeCompare(b.label));
  const countries = reference.countries.map(country => ({ value: country.code, label: country.name }))
    .sort((a, b) => a.label.localeCompare(b.label));
  const requested = typeof params.providers === "string" ? params.providers.split(",") : [];
  const selected = [...new Set(requested)].filter(slug => providers.some(provider => provider.value === slug));
  const homeCountry = session?.organization?.entityCountry ?? "";
  const paramFrom = typeof params.from === "string" ? params.from.toUpperCase() : "";
  const paramTo = typeof params.to === "string" ? params.to.toUpperCase() : "";
  const hasParamRoute = countries.some(c => c.value === paramFrom) && countries.some(c => c.value === paramTo);

  return (
    <div className="flex flex-col gap-5">
      <CompareTypeTabs type="providers" />
      <RouteComparisonBoard
        providers={providers}
        countries={countries}
        initialProviders={[selected[0] ?? "", selected[1] ?? ""]}
        initialCountry={countries.some(country => country.value === homeCountry) ? homeCountry : ""}
        initialRoute={hasParamRoute ? { from: paramFrom, to: paramTo } : undefined}
        initialRates={initialRates}
      />
    </div>
  );
}
