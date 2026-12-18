import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { MobileGlassNav } from "./mobile-glass-nav";
import { NavGlyph, ProfileGlyph, type NavIconKey, type ProfileIconKey } from "./nav-icons";
import { ProfileGlassSwitch } from "../ui/liquid-glass";

const ALL_NAV_KEYS: NavIconKey[] = [
  "home",
  "ask",
  "convert",
  "invoice",
  "payroll",
  "compare",
  "map",
  "saved",
  "agent",
  "company",
  "find-route",
  "activity",
  "developers",
  "connectors",
  "settings",
  "help",
  "wallet",
  "more",
  "sign-in",
  "sign-out",
  "plan",
];

const ALL_PROFILE_KEYS: ProfileIconKey[] = ["personal", "freelancer", "business"];

describe("YC-style nav glyphs and liquid-glass navigation", () => {
  it("renders unique multi-tone SVG artwork for every navigation destination", () => {
    const rendered = ALL_NAV_KEYS.map((key) => ({
      key,
      markup: renderToStaticMarkup(<NavGlyph name={key} active tone="dark" size={18} />),
    }));

    for (const { markup } of rendered) {
      expect(markup).toContain("<svg");
      expect(markup).toContain('viewBox="0 0 20 20"');
      expect(markup).toContain('stroke="currentColor"');
      expect(markup).not.toMatch(/#(?:fbbf24|ff9c6e|e879f9|2dd4bf)/i);
    }

    const uniqueSvgs = new Set(rendered.map((item) => item.markup));
    expect(uniqueSvgs.size).toBe(ALL_NAV_KEYS.length);
  });

  it("renders unique multi-tone SVG artwork for each profile switcher glyph", () => {
    const rendered = ALL_PROFILE_KEYS.map((profile) =>
      renderToStaticMarkup(<ProfileGlyph profile={profile} active tone="dark" size={16} />),
    );
    expect(new Set(rendered).size).toBe(ALL_PROFILE_KEYS.length);
  });

  it("renders ProfileGlassSwitch cleanly in both glass and light modes with aria-pressed state", () => {
    const onChange = vi.fn();
    const glassMarkup = renderToStaticMarkup(
      <ProfileGlassSwitch surface="glass" value="freelancer" onChange={onChange} ariaLabel="Who is this for" />,
    );
    const lightMarkup = renderToStaticMarkup(
      <ProfileGlassSwitch surface="light" value="business" onChange={onChange} ariaLabel="Using stablecoins as" />,
    );

    expect(glassMarkup).toContain("Personal");
    expect(glassMarkup).toContain("Freelancer");
    expect(glassMarkup).toContain("Business");
    expect(glassMarkup).toContain('aria-pressed="true"');

    expect(lightMarkup).toContain("Personal");
    expect(lightMarkup).toContain("Freelancer");
    expect(lightMarkup).toContain("Business");
    expect(lightMarkup).toContain('aria-pressed="true"');
  });

  it("renders MobileGlassNav cleanly and marks the active route with aria-current=\"page\"", () => {
    const pricesMarkup = renderToStaticMarkup(
      <MobileGlassNav
        pathname="/app/prices"
        area="Transfer"
        mobileOpen={false}
        hidden={false}
        lock={() => false}
        onAskToSignIn={vi.fn()}
        onOpenMore={vi.fn()}
      />,
    );

    expect(pricesMarkup).not.toContain("Home");
    expect(pricesMarkup).toContain("Saved");
    expect(pricesMarkup.match(/>Convert</g)).toHaveLength(1);
    expect(pricesMarkup).toContain("Compare");
    expect(pricesMarkup).toContain("History");
    expect(pricesMarkup).toContain("More");
    expect(pricesMarkup).toMatch(/<a\b(?=[^>]*aria-current="page")(?=[^>]*href="\/app\/prices")[^>]*>/);

    const compareMarkup = renderToStaticMarkup(
      <MobileGlassNav
        pathname="/app/compare"
        area="Routes"
        mobileOpen={false}
        hidden={false}
        lock={() => false}
        onAskToSignIn={vi.fn()}
        onOpenMore={vi.fn()}
      />,
    );
    expect(compareMarkup).toMatch(/<a\b(?=[^>]*aria-current="page")(?=[^>]*href="\/app\/compare")[^>]*>/);

    const savedMarkup = renderToStaticMarkup(
      <MobileGlassNav
        pathname="/app/saved"
        area="Saved"
        mobileOpen={false}
        hidden={false}
        lock={() => false}
        onAskToSignIn={vi.fn()}
        onOpenMore={vi.fn()}
      />,
    );
    expect(savedMarkup).toMatch(/<a\b(?=[^>]*aria-current="page")(?=[^>]*href="\/app\/saved")[^>]*>/);
  });
});
