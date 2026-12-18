import type { Metadata } from "next";
import { requirePageSession } from "../../../lib/auth";
import { hasDirectoryAccess } from "../../../lib/directory-access";
import { DirectoryLocked } from "../../../components/app/directory/directory-locked";
import { isFeatureClosed } from "../../../lib/coming-soon";
import { loadDirectoryCatalog } from "../../../lib/provider-directory-catalog";
import {
  DirectoryBrowser,
  type DirectoryInitialFilters,
  type DirectorySortKey,
} from "../../../components/app/directory/directory-browser";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Provider directory",
  description:
    "Search every payment provider, bank, transfer app, export receiving account, and stablecoin rail recorded in Railor.",
};

const VALID_SORTS = new Set<DirectorySortKey>([
  "richness",
  "name_asc",
  "name_desc",
  "live_first",
  "countries_desc",
  "currencies_desc",
]);

function firstString(value: string | string[] | undefined): string | undefined {
  const raw = Array.isArray(value) ? value[0] : value;
  if (typeof raw !== "string") return undefined;
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function parseSort(value: string | string[] | undefined): DirectorySortKey | undefined {
  const candidate = firstString(value);
  if (!candidate) return undefined;
  return VALID_SORTS.has(candidate as DirectorySortKey)
    ? (candidate as DirectorySortKey)
    : undefined;
}

function parseInitialFilters(
  params: Record<string, string | string[] | undefined>,
): DirectoryInitialFilters {
  const q = firstString(params.q)?.slice(0, 200);
  const category = firstString(params.category);
  const useCase = firstString(params.useCase);
  const coverage = firstString(params.coverage);
  const blockchain = firstString(params.blockchain);
  const rail = firstString(params.rail);
  const ramp = firstString(params.ramp);
  const audience = firstString(params.audience);
  const region = firstString(params.region);
  const country = firstString(params.country);
  const currency = firstString(params.currency);
  const sort = parseSort(params.sort);
  const api = firstString(params.api);
  const alert = firstString(params.alert);

  return {
    ...(q ? { q } : {}),
    ...(category ? { category } : {}),
    ...(useCase ? { useCase } : {}),
    ...(coverage ? { coverage } : {}),
    ...(blockchain ? { blockchain } : {}),
    ...(rail ? { rail } : {}),
    ...(ramp ? { ramp } : {}),
    ...(audience ? { audience } : {}),
    ...(region ? { region } : {}),
    ...(country ? { country } : {}),
    ...(currency ? { currency } : {}),
    ...(sort ? { sort } : {}),
    ...(api ? { api } : {}),
    ...(alert ? { alert } : {}),
  };
}

export default async function DirectoryPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = await requirePageSession();
  // Checked before the catalog loads, so an unapproved workspace is sent none of it.
  if (!(await hasDirectoryAccess(session))) return <DirectoryLocked />;
  const [params, catalog] = await Promise.all([searchParams, loadDirectoryCatalog()]);
  const initialFilters = parseInitialFilters(params);
  const canUseAsk = !isFeatureClosed("ask", session.user.isAdmin);

  return (
    <DirectoryBrowser
      catalog={catalog}
      initialFilters={initialFilters}
      canUseAsk={canUseAsk}
    />
  );
}
