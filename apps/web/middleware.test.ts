import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { middleware } from "./middleware";

afterEach(() => vi.unstubAllEnvs());

const post = (url: string, headers: Record<string, string>) => middleware(new NextRequest(url, { method: "POST", headers }));

it("permits only the standalone comparison widget to be framed", () => {
  const path = "/embed/compare/70d5c6bf-88e4-484e-abe3-1bd8efbc2300";
  const headers = (suffix: string) => middleware(new NextRequest("https://www.railor.xyz" + suffix)).headers;
  expect(headers(path).get("x-frame-options")).toBeNull();
  expect(headers(path).get("content-security-policy")).toContain("frame-ancestors 'self' https:");
  for (const privatePath of ["/app/fx", "/app/developers/widget", "/embed/compare/invalid", path + "/app"]) {
    expect(headers(privatePath).get("x-frame-options")).toBe("DENY");
    expect(headers(privatePath).get("content-security-policy")).toContain("frame-ancestors 'none'");
  }
});

it("only forwards known public tool destinations to the workspace layout", () => {
  const tool = (path: string) => middleware(new NextRequest("https://www.railor.xyz" + path, {
    headers: { "x-railor-public-tool": "/prices" },
  })).headers.get("x-middleware-request-x-railor-public-tool");
  expect(tool("/app/wallet")).toBeNull();
  expect(tool("/app/developers/widget?layout=calculator")).toBe("/tools/fx-widget?layout=calculator");
  expect(tool("/app/saved?id=sample")).toBeNull();
});

it.each(["GET", "HEAD"])("redirects old Tools bookmarks before rendering the page (%s)", method => {
  const response = middleware(new NextRequest("https://www.railor.xyz/tools", { method }));
  expect(response.status).toBe(307);
  expect(response.headers.get("location")).toBe("https://www.railor.xyz/tools/currency-converter");
  const calculator = middleware(new NextRequest("https://www.railor.xyz/tools/currency-converter", { method }));
  expect(calculator.headers.get("location")).toBeNull();
  const admin = middleware(new NextRequest("https://admin.railor.xyz/tools", { method }));
  expect(admin.headers.get("x-middleware-rewrite")).toBe("https://admin.railor.xyz/admin/tools");
});

describe("production canonical origin", () => {
  it("allows remote MCP clients on the two exact paths only", () => {
    for (const path of ["/api/mcp", "/api/mcp/public", "/api/mcp/public/other"]) {
      const response = middleware(new NextRequest("https://www.railor.xyz" + path, {
        method: "POST", headers: { origin: "https://client.example", "content-type": "application/json" },
      }));
      expect(response.status).toBe(path.endsWith("/other") ? 403 : 200);
    }
  });
  it("redirects pages and OAuth starts to the configured origin, preserving path and query", () => {
    vi.stubEnv("VERCEL_ENV", "production"); vi.stubEnv("APP_ORIGIN", "https://www.railor.xyz");
    for (const path of ["/prices?from=USD&to=INR", "/api/auth/oauth/google?returnTo=%2Fapp"]) {
      const response = middleware(new NextRequest(`https://railor.xyz${path}`));
      expect(response.status).toBe(308);
      expect(response.headers.get("location")).toBe(`https://www.railor.xyz${path}`);
    }
  });
  it("serves API and signed webhook traffic directly on either host so credentials survive", () => {
    vi.stubEnv("VERCEL_ENV", "production"); vi.stubEnv("APP_ORIGIN", "https://www.railor.xyz");
    for (const path of ["/v1/providers", "/v1/prices", "/api/mcp", "/api/connector/poll", "/api/internal/payments-reconcile", "/api/webhooks/providers/wise/test", "/api/health/ready"]) {
      const response = middleware(new NextRequest(`https://railor.xyz${path}`, { headers: { authorization: "Bearer audit-test-key" } }));
      expect(response.status).toBe(200); expect(response.headers.get("location")).toBeNull();
    }
  });
  it("does not force a preview or local test onto production", () => {
    vi.stubEnv("VERCEL_ENV", "preview"); vi.stubEnv("APP_ORIGIN", "https://www.railor.xyz");
    expect(middleware(new NextRequest("https://preview.vercel.app/login")).status).toBe(200);
    vi.stubEnv("VERCEL_ENV", "");
    expect(middleware(new NextRequest("http://localhost:3000/login")).status).toBe(200);
  });
});

describe("trailing slash", () => {
  it("redirects once to the clean address, keeping the query, and never to another host", () => {
    const location = (url: string) => middleware(new NextRequest(url)).headers.get("location");
    expect(location("https://www.railor.xyz/pricing/?a=1")).toBe("https://www.railor.xyz/pricing?a=1");
    expect(location("https://www.railor.xyz//evil.example/")).toBe("https://www.railor.xyz/evil.example");
  });
});

describe("cookie API origin check", () => {
  it("accepts a same-origin browser call even when APP_ORIGIN is missing or malformed", () => {
    vi.stubEnv("NODE_ENV", "production"); vi.stubEnv("APP_ORIGIN", "");
    expect(post("https://www.example.com/api/search", { origin: "https://www.example.com" }).status).toBe(200);
    vi.stubEnv("APP_ORIGIN", "not a url");
    expect(post("https://www.example.com/api/search", { origin: "https://www.example.com" }).status).toBe(200);
  });
  it("accepts the address the browser used even when the server reports a different host name", () => {
    vi.stubEnv("NODE_ENV", "production"); vi.stubEnv("APP_ORIGIN", "");
    expect(post("http://localhost:3211/api/search", { origin: "http://127.0.0.1:3211", host: "127.0.0.1:3211" }).status).toBe(200);
    expect(post("http://localhost:3211/api/search", { origin: "http://evil.example", host: "127.0.0.1:3211" }).status).toBe(403);
  });
  it("accepts the canonical origin when it differs from the request host", () => {
    vi.stubEnv("NODE_ENV", "production"); vi.stubEnv("APP_ORIGIN", "https://www.example.com");
    expect(post("https://example.vercel.app/api/search", { origin: "https://www.example.com" }).status).toBe(200);
  });
  it("refuses another site, a missing origin, and an oversized body — with or without configuration", () => {
    for (const configured of ["", "https://www.example.com"]) {
      vi.stubEnv("NODE_ENV", "production"); vi.stubEnv("APP_ORIGIN", configured);
      expect(post("https://www.example.com/api/search", { origin: "https://evil.example" }).status).toBe(403);
      expect(post("https://www.example.com/api/search", {}).status).toBe(403);
    }
    expect(post("https://www.example.com/api/search", { origin: "https://www.example.com", "content-length": "70000" }).status).toBe(413);
  });
  it("allows up to 4 MB + framing on document extract uploads while still blocking oversized or cross-origin requests", () => {
    vi.stubEnv("NODE_ENV", "production"); vi.stubEnv("APP_ORIGIN", "");
    for (const path of ["/api/freelancer/extract", "/api/payroll/extract"]) {
      expect(post(`https://www.example.com${path}`, { origin: "https://www.example.com", "content-length": "160000" }).status).toBe(200);
      expect(post(`https://www.example.com${path}`, { origin: "https://www.example.com", "content-length": "4200000" }).status).toBe(200);
      expect(post(`https://www.example.com${path}`, { origin: "https://www.example.com", "content-length": "4500000" }).status).toBe(413);
      expect(post(`https://www.example.com${path}`, { origin: "https://evil.example", "content-length": "160000" }).status).toBe(403);
    }
  });
  it("leaves bearer-authenticated and provider-signed routes alone", () => {
    vi.stubEnv("NODE_ENV", "production"); vi.stubEnv("APP_ORIGIN", "");
    expect(post("https://www.example.com/v1/payments", {}).status).toBe(200);
    expect(post("https://www.example.com/api/webhooks/providers/bridge/abc", {}).status).toBe(200);
    expect(post("https://www.example.com/api/internal/payments-reconcile", {}).status).toBe(200);
  });
});

describe("admin.railor.xyz subdomain routing", () => {
  it("keeps admin.railor.xyz on its own host without redirecting to www.railor.xyz", () => {
    vi.stubEnv("VERCEL_ENV", "production");
    vi.stubEnv("APP_ORIGIN", "https://www.railor.xyz");

    const rootRes = middleware(new NextRequest("https://admin.railor.xyz/"));
    expect(rootRes.status).toBe(200);
    expect(rootRes.headers.get("location")).toBeNull();
    expect(rootRes.headers.get("x-middleware-rewrite")).toBe("https://admin.railor.xyz/admin");
    expect(rootRes.headers.get("x-robots-tag")).toBe("noindex, nofollow");
    expect(rootRes.headers.get("cache-control")).toBe("private, no-store");

    const loginRes = middleware(new NextRequest("https://admin.railor.xyz/login"));
    expect(loginRes.status).toBe(200);
    expect(loginRes.headers.get("x-middleware-rewrite")).toBe("https://admin.railor.xyz/admin/login");

    const paymentsRes = middleware(new NextRequest("https://admin.railor.xyz/payments?status=unknown"));
    expect(paymentsRes.status).toBe(200);
    expect(paymentsRes.headers.get("x-middleware-rewrite")).toBe("https://admin.railor.xyz/admin/payments?status=unknown");
  });

  it("does not double-prefix /admin paths or rewrite APIs on admin.railor.xyz", () => {
    const alreadyAdmin = middleware(new NextRequest("https://admin.railor.xyz/admin/tools"));
    expect(alreadyAdmin.status).toBe(200);
    expect(alreadyAdmin.headers.get("x-middleware-rewrite")).toBeNull();

    const magicPost = post("https://admin.railor.xyz/api/auth/magic", { origin: "https://admin.railor.xyz" });
    expect(magicPost.status).toBe(200);
    expect(magicPost.headers.get("x-middleware-rewrite")).toBeNull();
  });
});
