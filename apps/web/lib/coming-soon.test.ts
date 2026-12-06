import { describe, expect, it } from "vitest";
import { comingSoonFeatureFor, isComingSoonPath, isFeatureClosed } from "./coming-soon";

describe("unreleased feature gating for admin vs normal users", () => {
  it("closes unreleased preview features (including Ask Metabolic / agent) for normal users", () => {
    expect(isFeatureClosed("ask", false)).toBe(true);
    expect(isFeatureClosed("agent", false)).toBe(true);
    expect(isFeatureClosed("rules", false)).toBe(true);
    expect(isFeatureClosed("approvals", false)).toBe(true);
    expect(comingSoonFeatureFor("/app/ask", false)).toBe("ask");
    expect(isComingSoonPath("/app/ask", false)).toBe(true);
    expect(isFeatureClosed("sunday", false)).toBe(true);
    expect(comingSoonFeatureFor("/app/sunday", false)).toBe("sunday");
  });

  it("opens unreleased preview features for admin accounts", () => {
    expect(isFeatureClosed("ask", true)).toBe(false);
    expect(isFeatureClosed("agent", true)).toBe(false);
    expect(isFeatureClosed("rules", true)).toBe(false);
    expect(isFeatureClosed("approvals", true)).toBe(false);
    expect(comingSoonFeatureFor("/app/ask", true)).toBeNull();
    expect(isComingSoonPath("/app/ask", true)).toBe(false);
    expect(isFeatureClosed("sunday", true)).toBe(false);
    expect(comingSoonFeatureFor("/app/sunday", true)).toBeNull();
  });
});
