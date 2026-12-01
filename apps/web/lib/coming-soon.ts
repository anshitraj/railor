/**
 * Features that are built but not open to customers yet. Flip one to false to open it:
 * its page, its place in the menu and every shortcut to it come back together.
 */
export const COMING_SOON = {
  /** "Use AI to find route", the Railor agent. */
  agent: true,
  /** Company rules: limits, providers and approval thresholds. */
  rules: true,
  /** Needs review: the queue of payments waiting on a teammate. */
  approvals: true,
} as const;

export type ComingSoonFeature = keyof typeof COMING_SOON;

const PATHS: Record<ComingSoonFeature, string> = { agent: "/app/agent", rules: "/app/policies", approvals: "/app/approvals" };

/** The feature a workspace path belongs to, when that feature isn't open yet. */
export function comingSoonFeatureFor(path: string): ComingSoonFeature | null {
  for (const feature of Object.keys(PATHS) as ComingSoonFeature[]) {
    const base = PATHS[feature];
    if (COMING_SOON[feature] && (path === base || path.startsWith(`${base}/`) || path.startsWith(`${base}#`))) return feature;
  }
  return null;
}

export const isComingSoonPath = (path: string) => comingSoonFeatureFor(path) !== null;
