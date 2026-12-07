import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { CustomerContext } from "@railor/core";
import { GET as ardRoute } from "../app/.well-known/ard.json/route";
import { GET as llmsFullRoute } from "../app/llms-full.txt/route";
import { GET as llmsRoute } from "../app/llms.txt/route";
import { GET as openApiRoute } from "../app/openapi.json/route";
import { GET as mcpRoute } from "../app/api/mcp/route";
import { ardManifest, mcpServerCard } from "./agent-discovery";
import { MCP_TOOL_NAMES } from "./mcp-meta";
import { openApiDocument } from "./openapi";
import { NAME_DISAMBIGUATION, absoluteUrl } from "./seo";
import { organizationJsonLd, webApplicationJsonLd, webPageJsonLd } from "./seo-schema";
import { WatchDigest, WatchTarget } from "./watchlists";

const METHODS = ["get", "post", "put", "patch", "delete"] as const;

describe("ARD catalog", () => {
  const { entries } = ardManifest();

  it("gives every entry what ARD v0.91 requires: identifier, name, type and exactly one of url or data", () => {
    for (const entry of entries) {
      expect(entry.identifier).toMatch(/^urn:air:railor\.xyz:[a-z]+:[a-z-]+$/);
      expect(entry.displayName).toBeTruthy();
      expect(entry.type).toMatch(/^application\/[a-z.+-]+$/);
      expect(Number("url" in entry) + Number("data" in entry)).toBe(1);
      expect(entry.representativeQueries.length).toBeGreaterThanOrEqual(2);
      expect(entry.representativeQueries.length).toBeLessThanOrEqual(5);
    }
    expect(new Set(entries.map((entry) => entry.identifier)).size).toBe(entries.length);
  });

  it("lists only what exists: no A2A agent, because there is no A2A endpoint", () => {
    expect(entries.map((entry) => entry.type)).toEqual(["application/mcp-server-card+json", "application/openapi+json"]);
    expect(existsSync(path.join(__dirname, "..", "app", ".well-known", "agent-card.json"))).toBe(false);
  });

  it("is served as JSON that browser clients on other origins may read", async () => {
    const response = ardRoute();
    expect(response.headers.get("content-type")).toContain("application/json");
    expect(response.headers.get("access-control-allow-origin")).toBe("*");
    expect(await response.json()).toEqual(JSON.parse(JSON.stringify(ardManifest())));
  });
});

describe("MCP server card", () => {
  const card = mcpServerCard();

  it("fits the Server Card schema's limits and points at the real endpoint", () => {
    expect(card.name).toMatch(/^[a-zA-Z0-9.-]+\/[a-zA-Z0-9._-]+$/);
    expect(card.description.length).toBeLessThanOrEqual(100);
    expect(card.remotes[0]!.url).toBe(absoluteUrl("/api/mcp"));
    expect(existsSync(path.join(__dirname, "..", "app", "api", "mcp", "route.ts"))).toBe(true);
  });

  it("names exactly the tools the server lists, with its version and protocol versions", async () => {
    const server = await (await mcpRoute(new Request("https://railor.test/api/mcp"))).json();
    expect(server.tools).toEqual([...MCP_TOOL_NAMES]);
    expect(server.version).toBe(card.version);
    expect(server.protocol_versions).toEqual(card.remotes[0]!.supportedProtocolVersions);
  });
});

describe("MCP registry file", () => {
  it("says the same about the server as the card agents read from the site", () => {
    const published = JSON.parse(readFileSync(path.join(__dirname, "..", "..", "..", "server.json"), "utf8"));
    const card = mcpServerCard();
    for (const key of ["name", "title", "description", "version"] as const) expect(published[key], key).toBe(card[key]);
    expect(published.remotes[0].url).toBe("https://www.railor.xyz/api/mcp");
    expect(published.remotes[0].headers).toEqual(card.remotes[0]!.headers);
  });
});

describe("OpenAPI document", () => {
  const spec = openApiDocument();
  const paths = spec.paths as Record<string, Record<string, { operationId?: string }>>;
  const operations = Object.entries(paths).flatMap(([route, item]) => METHODS.filter((method) => item[method]).map((method) => ({ route, method, operation: item[method]! })));

  it("describes only paths and methods that a route file really exports", () => {
    expect(operations.length).toBeGreaterThan(10);
    for (const { route, method } of operations) {
      const file = path.join(__dirname, "..", "app", ...route.split("/").filter(Boolean).map((part) => part.replace(/^\{(.+)\}$/, "[$1]")), "route.ts");
      expect(existsSync(file), route).toBe(true);
      expect(readFileSync(file, "utf8"), `${method} ${route}`).toMatch(new RegExp(`export (async function|const) ${method.toUpperCase()}\\b`));
    }
  });

  it("has unique operation ids and no dangling references", () => {
    const ids = operations.map(({ operation }) => operation.operationId);
    expect(ids.every(Boolean)).toBe(true);
    expect(new Set(ids).size).toBe(ids.length);
    for (const [, group, name] of JSON.stringify(spec).matchAll(/"\$ref":"#\/components\/(\w+)\/(\w+)"/g)) {
      expect((spec.components as unknown as Record<string, Record<string, unknown>>)[group!]![name!], `${group}/${name}`).toBeDefined();
    }
  });

  it("offers only values the request validators accept", () => {
    const properties = (route: string) => (paths[route] as any).post.requestBody.content["application/json"].schema.properties;
    const context = properties("/v1/prices").context.properties;
    for (const profile of context.profile.enum) for (const direction of context.direction.enum) for (const purpose of context.purpose.enum) for (const paymentMethod of context.paymentMethod.enum) {
      expect(CustomerContext.safeParse({ profile, country: "IN", direction, purpose, paymentMethod }).success).toBe(true);
    }
    expect(properties("/v1/watchlists").target_type.enum).toEqual(WatchTarget.options);
    expect(properties("/v1/watchlists").digest.enum).toEqual(WatchDigest.options);
  });

  it("is served at /openapi.json on the canonical origin", async () => {
    const served = await openApiRoute().json();
    expect(served.openapi).toBe("3.1.0");
    expect(served.servers[0].url).toBe(absoluteUrl("/"));
  });
});

describe("llms.txt", () => {
  it("says when to use Railor, how to call it and where the developer docs are", async () => {
    const text = await llmsRoute().text();
    expect(text.startsWith("# Railor\n")).toBe(true);
    for (const part of ["## When to use Railor", "Do not use Railor to", "## How an agent calls Railor", "## Developer Documentation", absoluteUrl("/llms-full.txt"), absoluteUrl("/api/mcp"), absoluteUrl("/openapi.json"), absoluteUrl("/.well-known/ard.json")]) {
      expect(text).toContain(part);
    }
    expect(text).not.toContain("agent-card");
  });

  it("tells Railor at railor.xyz apart from the other business of the same name", async () => {
    expect(await llmsRoute().text()).toContain(NAME_DISAMBIGUATION);
    expect(await llmsFullRoute().text()).toContain(NAME_DISAMBIGUATION);
    expect(organizationJsonLd().disambiguatingDescription).toBe(NAME_DISAMBIGUATION);
  });

  it("publishes /llms-full.txt with all guides, verified dates, FAQs, and country corridors", async () => {
    const res = llmsFullRoute();
    expect(res.headers.get("content-type")).toContain("text/plain");
    const text = await res.text();
    expect(text).toContain("# Railor — Full Knowledge & Corridor Index");
    expect(text).toContain("## Editorial Transfer & Compliance Guides (21 Guides)");
    expect(text).toContain("How to send money abroad, step by step");
    expect(text).toContain("Key takeaways:");
    expect(text).toContain("FAQ:");
    expect(text).toContain("Sources:");
    expect(text).toContain(absoluteUrl("/send-money/india"));
  });
});

describe("organization facts", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("publishes no contact point until a contact address is configured, and never an invented postal address", () => {
    vi.stubEnv("CONTACT_EMAIL", "");
    expect(organizationJsonLd()).not.toHaveProperty("contactPoint");
    expect(organizationJsonLd()).not.toHaveProperty("address");
    vi.stubEnv("CONTACT_EMAIL", "hello@example.com");
    expect(organizationJsonLd()).toMatchObject({ contactPoint: { "@type": "ContactPoint", contactType: "customer support", email: "hello@example.com" } });
  });

  it("declares the product in words search tools can read and emits dateModified on WebPage schema", () => {
    expect(organizationJsonLd().knowsAbout).toContain("money transfer");
    expect(webApplicationJsonLd().keywords).toContain("money transfer");
    expect(
      webPageJsonLd({
        name: "USD to INR",
        description: "Live rates",
        path: "/usd-to-inr",
        dateModified: "2026-11-29",
      }),
    ).toMatchObject({
      "@type": "WebPage",
      dateModified: "2026-11-29",
    });
  });
});
