/**
 * Railor's public profiles. The footer and the search-engine Organization data (`sameAs`)
 * both read this list. A bare home page with no profile path counts as a placeholder and
 * is never published as `sameAs`.
 */
export const SOCIAL_LINKS = {
  x: "https://x.com/railordotxyz",
  linkedin: "https://www.linkedin.com/company/railorxyz",
  github: "https://github.com/anshitraj/railor",
} as const;

/** Only real profile URLs: a link with no path is a placeholder. */
export function socialProfiles(): string[] {
  return Object.values(SOCIAL_LINKS).filter((url) => new URL(url).pathname.replace(/\/+$/, "") !== "");
}
