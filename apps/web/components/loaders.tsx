import styles from "./loaders.module.css";

/**
 * Small loaders for everyday waits. The full Railor animation
 * (railor-loading-screen.tsx) is kept for the two long, live price runs.
 * These load no images and animate transforms and opacity only.
 */

/** A page change: the shape of a page, shimmering. */
export function PageSkeleton({ label = "Loading page", standalone = false }: { label?: string; standalone?: boolean }) {
  return (
    <div className={styles.page} data-standalone={standalone || undefined} role="status" aria-live="polite">
      <span className={`skeleton ${styles.eyebrow}`} aria-hidden />
      <span className={`skeleton ${styles.heading}`} aria-hidden />
      <span className={styles.tiles} aria-hidden>
        <span className="skeleton" />
        <span className="skeleton" />
        <span className="skeleton" />
      </span>
      <span className={`skeleton ${styles.panel}`} aria-hidden />
      <span className="sr-only">{label}</span>
    </div>
  );
}

/** A route being checked: a dot travelling from one end to the other. */
export function RouteLoader({
  title,
  note,
  overlay = false,
  tone = "light",
}: {
  title: string;
  note?: string;
  /** Cover the nearest positioned parent while old results are still behind it. */
  overlay?: boolean;
  tone?: "light" | "dark";
}) {
  return (
    <div className={overlay ? styles.overlay : styles.inline} data-tone={tone} role="status" aria-live="polite">
      <div className={styles.route}>
        <span className={styles.track} aria-hidden>
          <i />
          <span className={styles.runner}><b /></span>
          <i />
        </span>
        <strong>{title}</strong>
        {note ? <small>{note}</small> : null}
      </div>
    </div>
  );
}

/** A price history chart that has not arrived yet. */
export function ChartSkeleton({ label }: { label: string }) {
  return (
    <div className={styles.chart} role="status" aria-live="polite">
      <span className={styles.bars} aria-hidden>
        {[38, 52, 46, 64, 58, 72, 66, 80, 70, 86, 78, 92].map((height, index) => (
          <i key={index} style={{ height: `${height}%`, animationDelay: `${index * 80}ms` }} />
        ))}
      </span>
      <span>{label}</span>
    </div>
  );
}

/** A list of provider rows that has not arrived yet. */
export function RowsSkeleton({ label, rows = 4 }: { label: string; rows?: number }) {
  return (
    <div className={styles.rows} role="status" aria-live="polite">
      {Array.from({ length: rows }, (_, index) => (
        <span className={styles.row} key={index} aria-hidden>
          <span className={`skeleton ${styles.avatar}`} />
          <span className={styles.lines}>
            <span className="skeleton" />
            <span className="skeleton" />
          </span>
          <span className={`skeleton ${styles.amount}`} />
        </span>
      ))}
      <span className="sr-only">{label}</span>
    </div>
  );
}
