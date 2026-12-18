import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { agentSetupPrompt, clientConfig, cursorInstallUrl, developerExampleQuery, setupSnippet, usesOAuth } from "./developer-setup";

describe("Cursor and Gemini MCP installation", () => {
  const base = "https://www.railor.xyz";
  const manifest = (path: string) => JSON.parse(readFileSync(resolve(__dirname, "../../../integrations", path), "utf8"));

  it("ships both public clients against the same Streamable HTTP endpoint without secrets", () => {
    const plugin = manifest("cursor-plugin/.cursor-plugin/plugin.json");
    expect(plugin.mcpServers).toBe("./mcp.json");
    expect(manifest("cursor-plugin/mcp.json")).toEqual(clientConfig("Cursor", base));
    expect(manifest("gemini-extension/gemini-extension.json").mcpServers).toEqual(clientConfig("Gemini CLI", base).mcpServers);
    const link = new URL(cursorInstallUrl(base + "/"));
    expect(link.searchParams.get("name")).toBe("railor");
    expect(JSON.parse(atob(link.searchParams.get("config")!))).toEqual({ url: base + "/api/mcp" });
    expect(clientConfig("Gemini CLI", base)).toEqual({ mcpServers: { railor: { httpUrl: base + "/api/mcp" } } });
  });

  it("uses the correct variable reference for each client and never embeds a key", () => {
    for (const client of ["Cursor", "Gemini CLI", "Google Gemini"] as const) {
      expect(setupSnippet(client, base, "private-fixture")).not.toContain("private-fixture");
      expect(agentSetupPrompt(client, base)).toContain("get_price_history");
    }
    expect(JSON.parse(setupSnippet("Gemini CLI", base, "")).mcpServers.railor.headers.Authorization).toBe("Bearer ${RAILOR_API_KEY}");
    expect(usesOAuth("Google Gemini")).toBe(true);
    expect(setupSnippet("Google Gemini", base, "")).toBe(base + "/api/mcp");
  });
});

describe("first-request examples", () => {
  it.each([["personal", "individual"], ["freelancer", "individual"], ["freelancer_business", "business"], ["payments", "business"]] as const)("uses the %s workspace's actual customer type", (building, expected) => {
    expect(developerExampleQuery({ building, entityCountry: "IN", targetCountries: ["AE"] })).toMatchObject({ entity_country: "IN", destination_country: "AE", customer_type: expected });
  });
  it("does not invent an AED destination currency for other countries", () => {
    const query = developerExampleQuery({ building: "personal", entityCountry: "IN", targetCountries: ["MX"] });
    expect(query.destination_country).toBe("MX"); expect(query).not.toHaveProperty("destination_currency");
  });
  it("preserves a saved fiat route and explicit customer instead of silently changing to USDC", () => {
    expect(developerExampleQuery({ building: "payments", entityCountry: "IN" }, { entityCountry: "GB", customerType: "individual", sourceCurrency: "GBP", destinationCountry: "IN", destinationCurrency: "INR", amount: 1000, namedRail: "UPI" })).toMatchObject({ entity_country: "GB", customer_type: "individual", source_currency: "GBP", destination_country: "IN", destination_currency: "INR", amount: 1000, named_rail: "UPI" });
    expect(developerExampleQuery({}, { sourceCurrency: "USD" })).not.toHaveProperty("asset");
  });
  it("matches a destination to its own saved currency preference", () => {
    expect(developerExampleQuery({ targetCountries: ["AE", "SG"], settlementCurrencies: ["AED", "SGD"] }, { destinationCountry: "SG" })).toMatchObject({ destination_currency: "SGD" });
  });
});
