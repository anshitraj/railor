import { getSession } from "../../lib/auth";
import { loadGuideDestinations } from "../../lib/guides/load";
import { MarketingNav } from "./nav";

/** Include the same account controls on public pages and on shared comparisons. */
export async function PublicHeader({ unavailable = false }: { unavailable?: boolean } = {}) {
  if (unavailable) return <MarketingNav signedIn={false} guideCountries={[]} />;
  const [session, destinations] = await Promise.all([getSession(), loadGuideDestinations()]);
  return <MarketingNav signedIn={Boolean(session)} guideCountries={destinations.popular} />;
}
