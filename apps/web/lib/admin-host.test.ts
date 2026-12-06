import { afterEach, describe, expect, it, vi } from "vitest";
import {
  adminRouteHref,
  isAdminHost,
  mainAppHref,
  normalizeHostname,
  rewriteAdminSubdomainPath,
  sharedSessionCookieDomain,
} from "./admin-host";

afterEach(() => vi.unstubAllEnvs());

describe("admin subdomain helpers", () => {
  it("recognizes admin.railor.xyz, admin.localhost, and custom ADMIN_ORIGIN", () => {
    expect(isAdminHost("admin.railor.xyz")).toBe(true);
    expect(isAdminHost("admin.railor.xyz:443")).toBe(true);
    expect(isAdminHost("admin.localhost:3000")).toBe(true);
    expect(isAdminHost("www.railor.xyz")).toBe(false);
    expect(isAdminHost("railor.xyz")).toBe(false);
    expect(isAdminHost("localhost:3000")).toBe(false);
    expect(isAdminHost("evil-admin.railor.xyz.attacker.com")).toBe(false);

    vi.stubEnv("ADMIN_ORIGIN", "https://ops.example.com");
    expect(isAdminHost("ops.example.com")).toBe(true);
    expect(isAdminHost("www.example.com")).toBe(false);
  });

  it("rewrites admin subdomain paths into /admin/* while keeping APIs, auth, and assets untouched", () => {
    expect(rewriteAdminSubdomainPath("/")).toBe("/admin");
    expect(rewriteAdminSubdomainPath("/login")).toBe("/admin/login");
    expect(rewriteAdminSubdomainPath("/payments")).toBe("/admin/payments");
    expect(rewriteAdminSubdomainPath("/tools")).toBe("/admin/tools");

    // Already prefixed or passthrough paths must not be double-rewritten
    expect(rewriteAdminSubdomainPath("/admin")).toBeNull();
    expect(rewriteAdminSubdomainPath("/admin/payments")).toBeNull();
    expect(rewriteAdminSubdomainPath("/api/auth/magic")).toBeNull();
    expect(rewriteAdminSubdomainPath("/auth/verify")).toBeNull();
    expect(rewriteAdminSubdomainPath("/_next/static/chunk.js")).toBeNull();
    expect(rewriteAdminSubdomainPath("/brand/railor-logo-light.png")).toBeNull();
    expect(rewriteAdminSubdomainPath("/robots.txt")).toBeNull();
  });

  it("formats admin and main-app links cleanly for both host modes", () => {
    expect(adminRouteHref("/admin", true)).toBe("/");
    expect(adminRouteHref("/admin/payments", true)).toBe("/payments");
    expect(adminRouteHref("/admin/login", true)).toBe("/login");
    expect(adminRouteHref("/admin/payments", false)).toBe("/admin/payments");

    expect(mainAppHref("/app/ask", true, "https://www.railor.xyz")).toBe("https://www.railor.xyz/app/ask");
    expect(mainAppHref("/app/ask", false, "https://www.railor.xyz")).toBe("/app/ask");
  });

  it("scopes shared session cookie domain to .railor.xyz only on railor.xyz hosts", () => {
    expect(sharedSessionCookieDomain("admin.railor.xyz")).toBe(".railor.xyz");
    expect(sharedSessionCookieDomain("www.railor.xyz")).toBe(".railor.xyz");
    expect(sharedSessionCookieDomain("railor.xyz")).toBe(".railor.xyz");
    expect(sharedSessionCookieDomain("localhost:3000")).toBeUndefined();
    expect(sharedSessionCookieDomain("admin.localhost:3000")).toBeUndefined();
    expect(normalizeHostname("Admin.Railor.XYZ:443, proxy.local")).toBe("admin.railor.xyz");
  });
});
