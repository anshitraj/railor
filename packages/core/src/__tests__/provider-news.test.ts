import { describe, expect, it } from "vitest";
import { alertFingerprint, canonicalUrl, isoWeek, matchProvider, parseTriage, type NewsArticle } from "../provider-news/index.js";
import { complianceAlertsFor, complianceFor, type ComplianceRule } from "../public-pricing/provider-compliance.js";

const known = [
  { slug: "aspora", name: "Aspora" },
  { slug: "wise", name: "Wise" },
  { slug: "skydo", name: "Skydo" },
];

const article = (title: string, url: string, snippet = ""): NewsArticle => ({ title, url, snippet, publishedAt: "2026-11-30T05:00:00.000Z", query: "q" });
const now = new Date("2026-11-30T12:00:00Z");

describe("canonicalUrl", () => {
  it("drops tracking parameters, fragments and www", () => {
    expect(canonicalUrl("https://www.Example.com/news/a/?utm_source=x&id=2#top")).toBe("https://example.com/news/a/?id=2");
    expect(canonicalUrl("javascript:alert(1)")).toBeNull();
  });
});

describe("matchProvider", () => {
  it("matches by slug, by name and through renamed brands", () => {
    expect(matchProvider("Aspora", known)?.slug).toBe("aspora");
    expect(matchProvider("Vance", known)?.slug).toBe("aspora");
    expect(matchProvider("WISE", known)?.slug).toBe("wise");
    expect(matchProvider("Some New Remit App", known)).toBeNull();
  });
});

describe("fingerprints", () => {
  it("are the same for one provider, kind and ISO week", () => {
    expect(isoWeek(new Date("2026-11-30T00:00:00Z"))).toBe("2026-W49");
    expect(alertFingerprint("aspora", "regulatory_action", new Date("2026-11-30Z"))).toBe(alertFingerprint("aspora", "regulatory_action", new Date("2026-12-03Z")));
    expect(alertFingerprint("aspora", "regulatory_action", new Date("2026-11-30Z"))).not.toBe(alertFingerprint("aspora", "outage", new Date("2026-11-30Z")));
  });
});

describe("parseTriage", () => {
  const articles = [
    article("ED searches Aspora over FEMA", "https://news.example/ed-aspora", "The Enforcement Directorate searched Aspora premises…"),
    article("Aspora raided", "https://other.example/aspora"),
    article("Wise launches new card", "https://news.example/wise-card"),
  ];

  it("turns a finding into a neutral draft with every source", () => {
    const [draft, ...rest] = parseTriage({ findings: [{
      articles: [0, 1], providerName: "Aspora (formerly Vance)", kind: "regulatory_action", label: "FEMA not compliant",
      title: "ED FEMA searches at Aspora", regime: "IN · ED / FEMA", detail: "News reports say the ED searched Aspora.",
      currencies: ["inr", "rupee"], countries: ["IN"], eventDate: "2026-11-27", confidence: 88, quote: "The Enforcement Directorate searched",
    }] }, articles, known, now);
    expect(rest).toHaveLength(0);
    expect(draft!.providerSlug).toBe("aspora");
    expect(draft!.label).toBe("Under regulatory review");
    expect(draft!.severity).toBe("alert");
    expect(draft!.currencies).toEqual(["INR"]);
    expect(draft!.sources.map((source) => source.url)).toEqual(["https://news.example/ed-aspora", "https://other.example/aspora"]);
    expect(draft!.sources[0]!.quote).toBe("The Enforcement Directorate searched");
    expect(Date.parse(draft!.expiresAt) - now.getTime()).toBe(90 * 86_400_000);
  });

  it("keeps an unlisted provider but marks it unmatched", () => {
    const [draft] = parseTriage({ findings: [{ articles: [1], providerName: "PayQuick Remit", kind: "outage", label: "Outage reported", title: "t", regime: "", detail: "d", confidence: 70 }] }, articles, known, now);
    expect(draft!.matched).toBe(false);
    expect(draft!.providerSlug).toBe("payquick-remit");
    expect(draft!.severity).toBe("caution");
  });

  it("drops unknown kinds, out-of-range articles and malformed output", () => {
    expect(parseTriage({ findings: [{ articles: [0], providerName: "Wise", kind: "launch", label: "x", title: "x", regime: "", detail: "x", confidence: 90 }] }, articles, known, now)).toEqual([]);
    expect(parseTriage({ findings: [{ articles: [9], providerName: "Wise", kind: "outage", label: "x", title: "x", regime: "", detail: "x", confidence: 90 }] }, articles, known, now)).toEqual([]);
    expect(parseTriage({ nope: true }, articles, known, now)).toEqual([]);
    expect(parseTriage("garbage", articles, known, now)).toEqual([]);
  });
});

describe("complianceFor with reviewed news alerts", () => {
  const live: ComplianceRule[] = [{
    slug: "skydo", status: "caution", label: "Outage reported", title: "Skydo payouts delayed", regime: "News",
    detail: "Reported delays.", sourceLabel: "example.com", sourceUrl: "https://example.com", updatedAt: "2026-11-30", currencies: ["INR"],
  }];

  it("shows a live alert on the routes it covers only", () => {
    expect(complianceFor("skydo", { from: "USD", to: "INR" }, live)?.label).toBe("Outage reported");
    expect(complianceFor("skydo", { from: "USD", to: "EUR" }, live)?.label).not.toBe("Outage reported");
  });

  it("matches renamed brands and leaves calls without live alerts unchanged", () => {
    const vance: ComplianceRule[] = [{ ...live[0]!, slug: "vance", status: "alert", label: "Under ED investigation" }];
    expect(complianceAlertsFor("aspora", { to: "INR" }, vance).map((alert) => alert.label)).toContain("Under ED investigation");
    expect(complianceFor("skydo", { from: "USD", to: "INR" })?.label).not.toBe("Outage reported");
  });
});
