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
    expect(COMPARISON_WIDTH).toBe(1180);
    expect(COMPARISON_HEIGHT).toBe(900);
    expect(COMPARISON_DURATION).toBe(780);
    for (const chapter of COMPARISON_CHAPTERS) {
      expect(chapter.frame).toBeGreaterThanOrEqual(0);
      expect(chapter.frame).toBeLessThan(COMPARISON_DURATION);
    }
  });

  it("renders the minimal Introducing Metabolic header without control bars and with logo-backed takeaway cards", () => {
    const html = renderToStaticMarkup(<MetabolicVsAiSection />);

    expect(html).toContain("Introducing");
    expect(html).toContain("Metabolic");
    expect(html).not.toContain("Same question, two answers");
    expect(html).not.toContain("Jump to video step");
    expect(html).not.toContain("Pause comparison video");
    expect(html).not.toContain("Replay comparison video");
    expect(html).not.toContain("🤖");
    expect(html).not.toContain("✅");
    expect(html).not.toContain("🕵️");
    expect(html).toContain("/brand/technology/claude.svg");
    expect(html).toContain("/brand/technology/chatgpt.svg");
    expect(html).toContain('data-ultron="false"');
    expect(html).toContain('data-ultron="true"');
    expect(html).toContain("ChatGPT / Claude");
    expect(html).toContain("Metabolic Ultron");
    expect(html).toContain("DashX 0.35% ($17.50)");
    expect(html).toContain("P0802/LUT");
    expect(html).toContain("illustrative, not a transcript");
    expect(html).not.toContain("202.50 saved");
    expect(html).not.toContain("92% lower");
  });
});
