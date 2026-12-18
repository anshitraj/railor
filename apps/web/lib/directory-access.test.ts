import { describe, expect, it } from "vitest";
import { hasApprovedBusinessAccess, isApprovedBusinessPath } from "./workspace-profile";

describe("approved business tools", () => {
  it("requires explicit approval independently of plan or legacy company profile", () => {
    expect(hasApprovedBusinessAccess(null)).toBe(false);
    for (const businessStatus of ["none", "pending", "rejected", undefined, null]) {
      const workspace = { businessStatus, building: "payments", plan: "business" };
      expect(hasApprovedBusinessAccess(workspace)).toBe(false);
    }
    expect(hasApprovedBusinessAccess({ businessStatus: "approved" })).toBe(true);
  });

  it("keeps comparison, route map and developers separate from the restricted tools", () => {
    for (const path of ["/app/directory", "/app/directory/wise", "/app/search?q=test", "/app/fx?from=USD"]) {
      expect(isApprovedBusinessPath(path)).toBe(true);
    }
    for (const path of ["/app/map", "/app/providers/wise", "/app/prices", "/app/developers/widget", "/app/intelligence"]) {
      expect(isApprovedBusinessPath(path)).toBe(false);
    }
  });
});
