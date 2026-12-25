import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { MCP_PROMPTS } from "./mcp-prompts";
import { MCP_TOOL_NAMES } from "./mcp-meta";

function packageFile(name: string) {
  return JSON.parse(readFileSync(new URL("../../../integrations/openai-plugin/" + name, import.meta.url), "utf8"));
}

it("keeps the directory questions and review examples in sync with the anonymous MCP endpoint", () => {
  const plugin = packageFile(".codex-plugin/plugin.json");
  const server = packageFile(".mcp.json").mcpServers.railor;
  expect(server.url).toBe("https://www.railor.xyz/api/mcp/public");
  expect(server.extensions["com.openai"].auth).toEqual({ type: "none" });
  const ui = plugin.interface;
  expect(ui.shortDescription.length).toBeLessThanOrEqual(30);
  expect(ui.longDescription.length).toBeLessThanOrEqual(4000);
  expect(ui.defaultPrompt).toEqual(MCP_PROMPTS.slice(0, 3).map(item => item.description));
  for (const prompt of ui.defaultPrompt) {
    expect(prompt.length).toBeLessThanOrEqual(128);
    expect(prompt).not.toMatch(/@|[\r\n]/);
  }
  const cases = plugin.extensions["com.openai"].review.test_cases;
  expect(cases.positive).toHaveLength(5);
  expect(cases.negative).toHaveLength(3);
  for (const example of cases.positive) {
    expect(MCP_PROMPTS.some(item => item.description === example.prompt)).toBe(true);
    expect(MCP_TOOL_NAMES).toContain(example.tools_triggered);
    expect(example.tools_triggered).not.toBe("get_price_history");
  }
});
