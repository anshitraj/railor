/**
 * Railor's public profiles. These two are placeholders that point at the sites' home
 * pages until the real accounts exist: replace the URLs here and the footer and the
 * search-engine Organization data update together. Placeholders (a bare home page with
 * no profile path) are not published as `sameAs`, so search engines are never told a
 * profile exists that doesn't.
 */
export const SOCIAL_LINKS = {
  x: "https://x.com",
  linkedin: "https://www.linkedin.com",
} as const;

/** Only real profile URLs: a link with no path is a placeholder. */
export function socialProfiles(): string[] {
  return Object.values(SOCIAL_LINKS).filter((url) => new URL(url).pathname.replace(/\/+$/, "") !== "");
}
