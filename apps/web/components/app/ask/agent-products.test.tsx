import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { AGENT_PRODUCTS, agentProduct, agentThemeFor } from "../../../lib/agent/brand";
import { AskAgent, ModelSelector, estimateDeliveryWait, getModelOptionFor } from "./ask-agent";
import { AgentLogo, SundayLogo } from "./agent-identity";

describe("Metabolic and Sunday share one chat", () => {
  it("paints Ultron red and Sunday purple, and nothing for plain Metabolic", () => {
    expect(agentThemeFor("metabolic", "standard")).toBe("metabolic");
    expect(agentThemeFor("metabolic", "deep")).toBe("metabolic");
    expect(agentThemeFor("metabolic", "ultron_plus")).toBe("ultron");
    expect(agentThemeFor("metabolic", "ultron_pro")).toBe("ultron");
    expect(agentThemeFor("sunday", "standard")).toBe("sunday");
    expect(agentThemeFor("sunday", "deep")).toBe("sunday");
  });

  it("falls back to Metabolic for an unknown product", () => {
    expect(agentProduct("sunday").name).toBe("Sunday");
    expect(agentProduct("nope").id).toBe("metabolic");
    expect(agentProduct(null).id).toBe("metabolic");
  });

  it("offers Sunday only Standard and Deep, under its own names", () => {
    expect(AGENT_PRODUCTS.sunday.modes).toEqual(["standard", "deep"]);
    expect(getModelOptionFor("standard", "sunday").name).toBe("Sunday Brief");
    expect(getModelOptionFor("deep", "sunday").name).toBe("Sunday Deep");
    expect(getModelOptionFor("standard", "metabolic").name).toBe("Metabolic Fast");
    const menu = renderToStaticMarkup(
      <ModelSelector product="sunday" mode="standard" open placement="down" onToggle={() => {}} onSelect={() => {}} />,
    );
    expect(menu).toContain("Sunday Brief");
    expect(menu).toContain("Sunday Deep");
    expect(menu).not.toContain("Ultron");
  });

  it("estimates Sunday runs longer than Metabolic's fast path", () => {
    expect(estimateDeliveryWait({ mode: "standard", phase: "thinking", elapsedSec: 0, product: "sunday" }).range).toBe("~30–60s");
    expect(estimateDeliveryWait({ mode: "standard", phase: "thinking", elapsedSec: 0 }).range).toBe("~10–20s");
  });

  it("renders the Sunday studio with its own name, prompts and colours", () => {
    const html = renderToStaticMarkup(<AskAgent product="sunday" storageKey="test-sunday" />);
    expect(html).toContain('data-product="sunday"');
    expect(html).toContain("Sunday");
    expect(html).toContain(AGENT_PRODUCTS.sunday.labels.placeholder);
    expect(html).not.toContain("Ask Metabolic anything");
  });

  it("gives the avatar a live ring only while working", () => {
    expect(renderToStaticMarkup(<AgentLogo product="sunday" live />)).toContain('data-live="true"');
    expect(renderToStaticMarkup(<AgentLogo product="metabolic" ultron />)).toContain('data-tone="ultron"');
    expect(renderToStaticMarkup(<SundayLogo size={20} />)).toContain("<svg");
  });
});
