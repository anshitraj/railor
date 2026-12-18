import { describe, expect, it } from "vitest";
import { isCompanyPath, isCompanyWorkspace, workspaceHome, visibleWorkspaceLink } from "./workspace-profile";

describe("company workspace gate", () => {
  it("keeps company tools for company workspaces only", () => {
    for (const building of ["personal", "freelancer", "freelancer_business"]) expect(isCompanyWorkspace(building)).toBe(false);
    for (const building of ["payments", "treasury", "other", null, undefined]) expect(isCompanyWorkspace(building)).toBe(true);
  });

  it("recognises company tool paths, including sub-pages and query strings", () => {
    expect(isCompanyPath("/app/audit")).toBe(true);
    expect(isCompanyPath("/app/decisions/123?x=1")).toBe(true);
    expect(isCompanyPath("/app/payroll#top")).toBe(false);
    expect(isCompanyPath("/app/prices")).toBe(false);
    expect(isCompanyPath("/app/policiesx")).toBe(false);
  });
});

describe("workspace navigation", () => {
  it("separates personal, freelancer and company destinations", () => {
    expect(workspaceHome({ building: "personal", businessStatus: "none" })).toBe("/app/prices");
    expect(workspaceHome({ building: "freelancer", businessStatus: "none" })).toBe("/app/prices?direction=receive");
    expect(workspaceHome({ building: "payments", businessStatus: "approved" })).toBe("/app/business");
    expect(workspaceHome({ building: "payments", businessStatus: "pending" })).toBe("/app/prices");
  });
  it("keeps the console and invoices available without advertising business-only tools", () => {
    for (const path of ["/app/developers", "/app/compare", "/app/freelancer"]) {
      expect(visibleWorkspaceLink(path, false, false)).toBe(true);
    }
    for (const path of ["/app/directory", "/app/fx", "/app/payroll", "/app/audit", "/app/policies"]) {
      expect(visibleWorkspaceLink(path, false, false)).toBe(false);
      expect(visibleWorkspaceLink(path, true, true)).toBe(true);
    }
    expect(visibleWorkspaceLink("/app/fx", false, true)).toBe(false);
  });
});
