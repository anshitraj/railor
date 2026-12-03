import { afterEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { canonicalRedirectEnabled, isProductionDeployment } from "./deploy-env";
import { requestOrigin } from "./security";
import { testModeAllowed } from "./billing/config";
import { requestIdentityFromHeaders } from "./rate-limit";
import { middleware } from "../middleware";

vi.mock("server-only", () => ({}));

afterEach(() => vi.unstubAllEnvs());

/** What a container sees: request.url carries the listen address, the headers carry the real one. */
const inContainer = (path: string, headers: Record<string, string> = {}) =>
  new NextRequest(`http://0.0.0.0:8080${path}`, { headers: { host: "www.railor.xyz", "x-forwarded-proto": "https", ...headers } });

function cloudRun() {
  vi.stubEnv("VERCEL_ENV", "");
  vi.stubEnv("K_SERVICE", "railor-web");
}

describe("Cloud Run", () => {
  it("counts as production, so test-mode payments stay off", () => {
    cloudRun();
    vi.stubEnv("BILLING_ALLOW_TEST_MODE", "");
    expect(isProductionDeployment()).toBe(true);
    expect(testModeAllowed()).toBe(false);
  });

  it("rate-limits on the address Google adds, not one the caller typed", () => {
    cloudRun();
    const sent = new Headers({ "x-forwarded-for": "6.6.6.6, 1.2.3.4" });
    expect(requestIdentityFromHeaders(sent)).toBe("1.2.3.4");
    vi.stubEnv("RAILOR_PROXY_HOPS", "1");
    expect(requestIdentityFromHeaders(new Headers({ "x-forwarded-for": "6.6.6.6, 1.2.3.4, 34.0.0.1" }))).toBe("1.2.3.4");
    expect(requestIdentityFromHeaders(new Headers())).toBe("anonymous");
  });

  it("reads the visitor's address from the headers", () => {
    expect(requestOrigin(inContainer("/app"))).toBe("https://www.railor.xyz");
    expect(requestOrigin(new Request("http://localhost:3000/x"))).toBe("http://localhost:3000");
    expect(requestOrigin(inContainer("/", { host: "evil.com/path" }))).toBe("http://0.0.0.0:8080");
  });

  it("serves its own address until the canonical redirect is switched on", () => {
    cloudRun();
    vi.stubEnv("APP_ORIGIN", "https://www.railor.xyz");
    vi.stubEnv("RAILOR_CANONICAL_REDIRECT", "");
    expect(canonicalRedirectEnabled()).toBe(false);
    expect(middleware(inContainer("/app", { host: "test-abc.a.run.app" })).status).toBe(200);
  });

  it("redirects other hosts, and never loops on the canonical one", () => {
    cloudRun();
    vi.stubEnv("APP_ORIGIN", "https://www.railor.xyz");
    vi.stubEnv("RAILOR_CANONICAL_REDIRECT", "enabled");
    expect(middleware(inContainer("/pricing?a=1")).status).toBe(200);
    const moved = middleware(inContainer("/pricing?a=1", { host: "railor.xyz" }));
    expect(moved.status).toBe(308);
    expect(moved.headers.get("location")).toBe("https://www.railor.xyz/pricing?a=1");
  });
});
