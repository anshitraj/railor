/**
 * Features that are built but not open to customers yet. Flip one to false to open it:
 * its page, its place in the menu and every shortcut to it come back together.
 */
export const COMING_SOON = {
  /** "Ask Metabolic" research agent (/app/ask). */
  ask: true,
  /** "Sunday", competitive intelligence for fintechs (/app/sunday). */
  sunday: true,
  /** "Use AI to find route", the Railor agent. */
  agent: true,
  /** Company rules: limits, providers and approval thresholds. */
  rules: true,
  /** Needs review: the queue of payments waiting on a teammate. */
  approvals: true,
} as const;

export type ComingSoonFeature = keyof typeof COMING_SOON;

const PATHS: Record<ComingSoonFeature, string> = {
  ask: "/app/ask",
  sunday: "/app/sunday",
  agent: "/app/agent",
  rules: "/app/policies",
  approvals: "/app/approvals",
};

/** True when a feature is still gated behind COMING_SOON for this viewer (admins can test unreleased features). */
export function isFeatureClosed(feature: ComingSoonFeature, isAdmin = false): boolean {
  return Boolean(COMING_SOON[feature]) && !isAdmin;
}

/** The feature a workspace path belongs to, when that feature isn't open yet. */
export function comingSoonFeatureFor(path: string, isAdmin = false): ComingSoonFeature | null {
  for (const feature of Object.keys(PATHS) as ComingSoonFeature[]) {
    const base = PATHS[feature];
    if (isFeatureClosed(feature, isAdmin) && (path === base || path.startsWith(`${base}/`) || path.startsWith(`${base}#`))) return feature;
  }
  return null;
}

export const isComingSoonPath = (path: string, isAdmin = false) => comingSoonFeatureFor(path, isAdmin) !== null;
