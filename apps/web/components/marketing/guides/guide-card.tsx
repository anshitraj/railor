import Link from "next/link";
import { Flag } from "@railor/ui";
import { GUIDE_TOPICS, guideHref, type GuideMeta } from "../../../lib/guides/catalog";
import styles from "./guides.module.css";

/** The picture on a guide's card: its drawn banner, or coins and flags for a guide that has none yet. */
export function GuideArt({ guide }: { guide: GuideMeta }) {
  if (guide.banner) {
    return (
      <div className={`${styles.art} ${styles.artBanner}`} data-topic={guide.topic} aria-hidden>
        {/* eslint-disable-next-line @next/next/no-img-element -- a small static vector illustration */}
        <img src={guide.banner} alt={guide.title} width={1200} height={440} loading="lazy" decoding="async" />
      </div>
    );
  }
  const [first, second] = guide.art.symbols;
  const [from, to] = guide.art.flags;
  return (
    <div className={styles.art} data-topic={guide.topic} aria-hidden>
      <span className="coin" data-metal="gold" style={{ "--size": "86px", left: "13%", top: "20%", rotate: "-10deg" } as React.CSSProperties}>{first}</span>
      {second ? <span className="coin" data-metal="silver" style={{ "--size": "64px", left: "44%", top: "46%", rotate: "9deg" } as React.CSSProperties}>{second}</span> : null}
      {from ? <span className={`sticker-flag ${styles.artFlag}`} style={{ left: "66%", top: "14%", "--tilt": "7deg" } as React.CSSProperties}><Flag code={from} size={30} round /></span> : null}
      {to ? <span className={`sticker-flag ${styles.artFlag}`} style={{ left: "78%", top: "52%", "--tilt": "-8deg", "--delay": ".08s" } as React.CSSProperties}><Flag code={to} size={30} round /></span> : null}
    </div>
  );
}

/** 2026-11-25 -> 25.11.26, the way the card dates itself. */
function cardDate(iso: string): string {
  const [year, month, day] = iso.split("-");
  return year && month && day ? `${day}.${month}.${year.slice(2)}` : iso;
}

/**
 * An article card: a rounded picture, the topic, the title, a short summary and who
 * wrote it with the date and reading time. Plain and flat, so a row of three reads like a magazine.
 */
export function GuideCard({ guide }: { guide: GuideMeta }) {
  const topic = GUIDE_TOPICS.find((item) => item.id === guide.topic);
  return (
    <Link href={guideHref(guide.slug)} className={styles.card}>
      <GuideArt guide={guide} />
      <span className={styles.cardBody}>
        {topic ? <span className={styles.topic}>{topic.label}</span> : null}
        <span className={styles.cardTitle}>{guide.title}</span>
        <span className={styles.cardSummary}>{guide.summary}</span>
        <span className={styles.byline}>
          <span className={styles.avatar} aria-hidden>
            {/* eslint-disable-next-line @next/next/no-img-element -- the small static brand mark */}
            <img src="/brand/railor-r.png" alt="Railor" width={20} height={26} loading="lazy" decoding="async" />
          </span>
          <span className={styles.bylineText}>
            <strong>Railor</strong>
            <small>
              <time dateTime={guide.updated}>{cardDate(guide.updated)}</time>
              <span>{guide.live ? "Live ranking" : `Read time ${guide.minutes} ${guide.minutes === 1 ? "minute" : "minutes"}`}</span>
            </small>
          </span>
        </span>
      </span>
    </Link>
  );
}
