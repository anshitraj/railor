import { describe, expect, it } from "vitest";
import { comingSoonFeatureFor, isComingSoonPath, isFeatureClosed } from "./coming-soon";

describe("unreleased feature gating for admin vs normal users", () => {
  it("opens Metabolic and keeps other previews closed for normal users", () => {
    expect(isFeatureClosed("ask", false)).toBe(false);
    expect(isFeatureClosed("rules", false)).toBe(true);
    expect(isFeatureClosed("approvals", false)).toBe(true);
    expect(comingSoonFeatureFor("/app/ask", false)).toBeNull();
    expect(isComingSoonPath("/app/ask", false)).toBe(false);
  });

  it("opens unreleased preview features for admin accounts", () => {
    expect(isFeatureClosed("ask", true)).toBe(false);
    expect(isFeatureClosed("rules", true)).toBe(false);
    expect(isFeatureClosed("approvals", true)).toBe(false);
    expect(comingSoonFeatureFor("/app/ask", true)).toBeNull();
    expect(isComingSoonPath("/app/ask", true)).toBe(false);
  });
});
