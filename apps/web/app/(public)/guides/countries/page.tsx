import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { PageHeader } from "../../../../components/marketing/page-header";
import { CountryLinks } from "../../../../components/marketing/guides/country-links";
import styles from "../../../../components/marketing/guides/guides.module.css";
import { getSession } from "../../../../lib/auth";
import { countrySeoHrefByCode } from "../../../../lib/country-seo";
import { convertHref } from "../../../../lib/guides/destinations";
import { loadGuideDestinations } from "../../../../lib/guides/load";
import { JsonLd } from "../../../../components/seo/json-ld";
import { pageMetadata } from "../../../../lib/seo";
import { breadcrumbJsonLd, itemListJsonLd } from "../../../../lib/seo-schema";

export const metadata = pageMetadata({
  title: "Send Money Abroad: Every Country Railor Compares",
  description: "Browse the destination countries Railor compares. Open live exchange rates, provider fees, local payout rails and KYC checklists for any corridor.",
  path: "/guides/countries",
});

export default async function CountriesPage() {
  const [session, destinations] = await Promise.all([getSession(), loadGuideDestinations()]);

  return (
    <div className={styles.hub}>
      <JsonLd data={[
        breadcrumbJsonLd([{ name: "Railor", path: "/" }, { name: "Guides", path: "/guides" }, { name: "Countries", path: "/guides/countries" }]),
        itemListJsonLd(
          "Countries compared by Railor",
          destinations.all.map((d) => ({
            name: `Send money to ${d.name} (${d.currency})`,
            path: countrySeoHrefByCode(d.code) ?? convertHref(d, { signedIn: Boolean(session) }),
          })),
        ),
      ]} />
      <PageHeader eyebrow="Guides" title="Send money to any country Railor compares">
        <p>Choose where the money is going. Railor opens the comparison with the country and its currency already selected, so you only add the amount.</p>
      </PageHeader>
      <section className={styles.block} aria-labelledby="all-title">
        <h2 id="all-title">{destinations.all.length ? `${destinations.all.length} destinations to choose from` : "Countries"}</h2>
        {destinations.all.length ? (
          <CountryLinks destinations={destinations.all} signedIn={Boolean(session)} />
        ) : (
          <p>The country list isn’t available right now. Open the comparison and pick a country there.</p>
        )}
        <Link href="/guides" className={styles.moreLink}>Back to guides<ArrowRight size={16} aria-hidden /></Link>
      </section>
    </div>
  );
}
