import { fxTicker, loadProviderSummaries, loadReferenceData } from "@railor/core";
import { getSession } from "../../../lib/auth";
import { PRESET_COMPARISONS } from "../../../lib/compare-presets";
import { RouteComparisonBoard } from "../../../components/app/route-comparison-board";
import { requireSignedIn } from "../../../lib/sign-in-gate";

export const dynamic = "force-dynamic";
export const metadata = { title: "Compare providers" };

export default async function ComparePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireSignedIn("/app/compare");
  const [params, summaries, reference, session, tickers] = await Promise.all([
    searchParams,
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
    <RouteComparisonBoard
      providers={providers}
      countries={countries}
      initialProviders={[selected[0] ?? "", selected[1] ?? ""]}
      initialCountry={countries.some(country => country.value === homeCountry) ? homeCountry : ""}
      initialRoute={hasParamRoute ? { from: paramFrom, to: paramTo } : undefined}
      initialRates={initialRates}
    />
  );
}
