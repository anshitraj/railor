import { pairGuides, relatedGuides } from "../../../lib/guides/catalog";
import { GuideCard } from "./guide-card";
import styles from "./guides.module.css";

/**
 * Guides about the pair in the calculator, shown under it: look at USD to INR
 * and the top-ten ranking and the India guides appear; switch to INR to USD and
 * the guides about sending from India take their place.
 */
export function RelatedGuides({ from, to }: { from: string; to: string }) {
  const guides = relatedGuides(from, to);
  if (!guides.length) return null;
  // Say so when nothing has been written about this exact route yet, rather than claim the guides are for it.
  const specific = pairGuides(from, to).length > 0;
  return (
    <section className={styles.relatedPrices} aria-labelledby="related-pair-title">
      <h2 id="related-pair-title">{specific ? `Guides for ${from} to ${to}` : "Before you send"}</h2>
      <p>{specific ? "Rules, costs and how to get more across, written for this route." : "How sending money abroad works and what it really costs, whatever the route."}</p>
      <div className={styles.grid}>{guides.map((guide) => <GuideCard key={guide.slug} guide={guide} />)}</div>
    </section>
  );
}
