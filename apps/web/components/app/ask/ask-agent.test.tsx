import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { AGENT_NAME } from "../../../lib/agent/brand";
import { AskAgent } from "./ask-agent";
import { MetabolicLogo, MetabolicOrbPlayer, MetabolicParallelWavePlayer } from "./metabolic-visuals";
import {
  SourceLogoStack,
  collectSourceVisuals,
  extractToolSourceVisuals,
  resolveProviderSlug,
  resolveSourceVisual,
} from "./source-visuals";

const plainText = (html: string) =>
  html
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&#x27;/g, "'")
    .replace(/\s+/g, " ")
    .trim();

describe("Metabolic agent UI", () => {
  it("rebrands Switchman to Metabolic across the studio shell", () => {
    expect(AGENT_NAME).toBe("Metabolic");
    const html = renderToStaticMarkup(<AskAgent storageKey="test-metabolic" />);
    const text = plainText(html);

    expect(text).toContain("Start talking to");
    expect(text).toContain("Metabolic");
    expect(text).not.toMatch(/switchman/i);
    expect(text).toContain("Standard");
    expect(text).toContain("Deep");
    expect(text).toContain("Ultron");
    expect(text).toContain("New chat");
    expect(html).toContain('aria-label="Chat history"');
    expect(html).toContain('data-mode="standard"');
  });

  it("renders Grok-style MetabolicLogo and Remotion orb SSR fallbacks in normal and Ultron modes", () => {
    const standardLogo = renderToStaticMarkup(<MetabolicLogo size={36} />);
    const ultronLogo = renderToStaticMarkup(<MetabolicLogo size={36} ultron />);
    expect(standardLogo).toContain('data-ultron="false"');
    expect(ultronLogo).toContain('data-ultron="true"');
    expect(ultronLogo).toContain("#ef4444");

    const thinkingOrb = renderToStaticMarkup(<MetabolicOrbPlayer size={44} phase="thinking" />);
    const ultronOrb = renderToStaticMarkup(<MetabolicOrbPlayer size={44} ultron phase="parallel" />);
    expect(thinkingOrb).toContain('data-metabolic-orb="fallback"');
    expect(thinkingOrb).toContain('data-phase="thinking"');
    expect(ultronOrb).toContain('data-ultron="true"');
    expect(ultronOrb).toContain('data-phase="parallel"');

    const wave = renderToStaticMarkup(<MetabolicParallelWavePlayer ultron activeCount={3} />);
    expect(wave).toContain('data-metabolic-wave="fallback"');
  });
});

describe("Metabolic live source & provider logo resolution", () => {
  it("resolves Railor, Reddit, bundled providers, regulators, and web domains accurately", () => {
    expect(
      resolveSourceVisual({ kind: "railor", title: "Railor price check USD -> INR", url: "/app/prices?from=USD&to=INR" }),
    ).toMatchObject({ kind: "railor", label: "Railor" });

    expect(
      resolveSourceVisual({ kind: "community", title: "r/developersIndia Skydo vs Wise", url: "https://www.reddit.com/r/developersIndia/comments/123" }),
    ).toMatchObject({ kind: "reddit", label: "Reddit" });

    expect(
      resolveSourceVisual({ kind: "official", title: "Skydo Pricing & e-FIRA", url: "https://www.skydo.com/pricing" }),
    ).toMatchObject({ kind: "provider", slug: "skydo", label: "Skydo" });

    expect(
      resolveSourceVisual({ kind: "official", title: "Wise India fees", url: "https://wise.com/in/pricing" }),
    ).toMatchObject({ kind: "provider", slug: "wise", label: "Wise" });

    expect(
      resolveSourceVisual({ kind: "web", title: "RBI FEMA circular", url: "https://www.rbi.org.in/scripts/NotificationUser.aspx" }),
    ).toMatchObject({ kind: "regulator", label: "rbi.org.in" });

    expect(
      resolveSourceVisual({ kind: "web", title: "Cross-border payments guide", url: "https://www.forbes.com/advisor/money-transfer" }),
    ).toMatchObject({ kind: "domain", domain: "forbes.com" });
  });

  it("extracts live provider and Reddit logos directly from running tool labels", () => {
    const visuals = extractToolSourceVisuals([
      "Railor KYC/KYB requirements: skydo",
      "Railor KYC/KYB requirements: wise",
      "Railor KYC/KYB requirements: dashx",
      'Searching Reddit: "Payoneer" India hidden fees',
      "Searching the web: Infinity pricing fees",
    ]);

    expect(visuals.map((v) => v.key)).toEqual([
      "provider:skydo",
      "provider:wise",
      "provider:dashx",
      "brand:reddit",
      "provider:payoneer",
      "provider:infinity",
    ]);

    expect(resolveProviderSlug("Xflow")).toEqual({ slug: "xflow", label: "Xflow" });
  });

  it("deduplicates overlapping source badges in SourceLogoStack", () => {
    const visuals = collectSourceVisuals(
      [
        { kind: "official", title: "Wise pricing", url: "https://wise.com/pricing" },
        { kind: "official", title: "Wise help", url: "https://wise.com/help" },
        { kind: "community", title: "Reddit Wise thread", url: "https://reddit.com/r/freelance/1" },
      ],
      ["Railor KYC/KYB requirements: skydo"],
    );

    expect(visuals.map((v) => v.key)).toEqual(["provider:wise", "brand:reddit", "provider:skydo"]);
    const html = renderToStaticMarkup(<SourceLogoStack visuals={visuals} max={5} size={18} />);
    expect(html).toContain('title="Wise"');
    expect(html).toContain('title="Reddit"');
    expect(html).toContain('title="Skydo"');
  });
});
