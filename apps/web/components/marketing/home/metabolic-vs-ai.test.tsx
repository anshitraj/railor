import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import {
  COMPARISON_CHAPTERS,
  COMPARISON_DURATION,
  COMPARISON_FPS,
  COMPARISON_HEIGHT,
  COMPARISON_WIDTH,
} from "./metabolic-comparison-video";
import { MetabolicVsAiSection } from "./metabolic-vs-ai";

describe("MetabolicVsAiSection (Remotion homepage comparison)", () => {
  it("defines valid 30fps Remotion timeline chapters within composition bounds", () => {
    expect(COMPARISON_FPS).toBe(30);
    expect(COMPARISON_WIDTH).toBe(1360);
    expect(COMPARISON_HEIGHT).toBe(760);
    expect(COMPARISON_DURATION).toBe(510);
    for (const chapter of COMPARISON_CHAPTERS) {
      expect(chapter.frame).toBeGreaterThanOrEqual(0);
      expect(chapter.frame).toBeLessThan(COMPARISON_DURATION);
    }
  });

  it("renders the YC comparison headline, interactive chapter controls, and all 3 AI takeaway cards", () => {
    const html = renderToStaticMarkup(<MetabolicVsAiSection />);

    expect(html).toContain("ChatGPT guesses.");
    expect(html).toContain("Metabolic verifies. Ultron investigates.");
    expect(html).toContain("1. Prompt &amp; Send");
    expect(html).toContain("2. Thinking &amp; Reddit Scan");
    expect(html).toContain("3. Generic AI Fails");
    expect(html).toContain("4. Metabolic + Ultron");
    expect(html).toContain("Why generic AI gets it wrong");
    expect(html).toContain("Metabolic · Verified first-party fees");
    expect(html).toContain("Metabolic Ultron · Deep investigation");
    expect(html).toContain("DashX (0.35%, $17.50)");
    expect(html).toContain("r/developersIndia");
  });
});
