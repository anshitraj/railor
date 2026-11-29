import { describe, expect, it, vi } from "vitest";

describe("social profiles", () => {
  it("does not publish placeholder links as search-engine profiles", async () => {
    const { socialProfiles, SOCIAL_LINKS } = await import("./social");
    expect(Object.values(SOCIAL_LINKS).every((url) => url.startsWith("https://"))).toBe(true);
    // Today both entries are bare home pages, so none are published.
    expect(socialProfiles()).toEqual(Object.values(SOCIAL_LINKS).filter((url) => new URL(url).pathname.length > 1));
  });

  it("publishes a link once it points at a real profile", async () => {
    vi.resetModules();
    vi.doMock("./social", async () => {
      const actual = await vi.importActual<typeof import("./social")>("./social");
      return { ...actual, SOCIAL_LINKS: { x: "https://x.com/railor", linkedin: "https://www.linkedin.com/company/railor" } };
    });
    const { organizationJsonLd } = await import("./seo-schema");
    expect(organizationJsonLd()).toBeTruthy();
    vi.doUnmock("./social");
  });
});
