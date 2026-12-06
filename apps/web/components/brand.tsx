/** Supplied Railor artwork, shared by navigation, authentication and feedback. */
export function RailorMark({ size = 22 }: { size?: number }) {
  const lift = Math.round(size * 0.16);
  return <span aria-hidden className="railor-mark relative inline-block shrink-0" style={{ width: size, height: size, marginRight: lift }}>
    <span className="absolute inset-0 rounded-[24%] bg-[var(--color-orange)]" style={{ transform: `translate(${lift}px, ${lift}px)` }} />
    <span className="relative flex h-full w-full items-center justify-center rounded-[24%] bg-[var(--color-brand)]">
      {/* eslint-disable-next-line @next/next/no-img-element -- bundled same-origin brand artwork */}
      <img src="/brand/railor-r.png" alt="Railor" width={250} height={320} className="h-[72%] w-auto" />
    </span>
  </span>;
}

/** Width ÷ height of the trimmed full-logo artwork (public/brand/railor-logo*.png, 748 × 240). */
const LOGO_RATIO = 748 / 240;

/**
 * The full Railor logo: the mark and the "Railor" wordmark with its orange i-dot, as supplied.
 * `tone` is the colour of the lettering: "dark" for light backgrounds, "light" (white) for dark ones.
 */
export function RailorLogo({ height = 34, tone = "dark", priority = false, className }: { height?: number; tone?: "dark" | "light"; priority?: boolean; className?: string }) {
  const width = Math.round(height * LOGO_RATIO);
  return (
    // eslint-disable-next-line @next/next/no-img-element -- bundled same-origin brand artwork
    <img src={tone === "light" ? "/brand/railor-logo-light.png" : "/brand/railor-logo.png"} alt="Railor" width={width} height={height}
      decoding="async" loading={priority ? "eager" : "lazy"} className={className} style={{ display: "block", flex: "none", width, height }} />
  );
}

/** The logo at the size of a mark of `size` pixels: for pages that used to show the mark beside the word. */
export function RailorBrand({ size = 28, tone = "dark", priority = false }: { size?: number; tone?: "dark" | "light"; priority?: boolean }) {
  return <RailorLogo height={Math.round(size * 1.18)} tone={tone} priority={priority} />;
}
