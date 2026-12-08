import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { BandVideo } from "../motion/band-video";
import { ProviderGlobe } from "./provider-globe";
import styles from "./home.module.css";

/** The interactive globe: every company whose head office we know, pinned to its city. */
export function RouteMapSection() {
  return (
    <section className={styles.mapSection} aria-labelledby="routes-title">
      {/* Still: a video decoding behind the 3D globe made this section stutter. */}
      <BandVideo name="night-corridors" opacity={0.28} still />
      <div className={styles.container}>
        <div className={styles.head}>
          <div>
            <p className={styles.eyebrow}>Global map</p>
            <h2 id="routes-title" className={styles.title}>Who moves your money, and from where.</h2>
          </div>
          <p className={styles.lead}>
            <Link href="/providers" className={styles.mapLink}>All providers <ArrowRight size={14} aria-hidden /></Link>
          </p>
        </div>
        <ProviderGlobe />
      </div>
    </section>
  );
}
