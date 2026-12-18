import { redirect } from "next/navigation";
import { buildGlobalRouteMap, loadReferenceData } from "@railor/core";
import { RankingPreset, RANKING_PRESET_LABEL } from "@railor/types";
import { getSession } from "../../../lib/auth";
import { encodeMapRoutes } from "../../../lib/map-routes";
import { GlobalRouteMap } from "../../../components/app/global-route-map";

export const metadata = { title: "Global route map" };
// Derived from capability graph + verified published schedules + corridor catalog.
export const revalidate = 300;

export default async function MapPage({
  searchParams,
}: {
  searchParams: Promise<{ preset?: string }>;
}) {
  const session = await getSession();
  if (!session?.organization) redirect("/login");

  const { preset: presetParam } = await searchParams;
  const preset = RankingPreset.safeParse(presetParam).data ?? "balanced";

  const [map, reference] = await Promise.all([
    buildGlobalRouteMap({ preset }),
    loadReferenceData(),
  ]);

  const touched = new Set([...map.entityCountries, ...map.destinationCountries]);
  const refNames = new Map(reference.countries.map((c) => [c.code, c.name]));
  const regionNames = new Intl.DisplayNames(["en"], { type: "region" });
  const countries = [...touched]
    .sort()
    .map((code) => ({
      code,
      name: refNames.get(code) ?? regionNames.of(code) ?? code,
    }));

  return (
    <GlobalRouteMap
      routes={encodeMapRoutes(map.routes)}
      countries={countries}
      preset={preset}
      presets={RankingPreset.options.map((value) => ({
        value,
        label: RANKING_PRESET_LABEL[value],
      }))}
      providersChecked={map.providersChecked}
      cheapestOverall={map.cheapestOverall}
    />
  );
}
