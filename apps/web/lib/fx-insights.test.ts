import { describe, expect, it } from "vitest";
import { observationsCsv, summarize, validRoute, priceParams } from "./fx-insights";
import { designs, layouts, widgetConfig, widgetPrompt, widgetSkill } from "./comparison-widget";
import type { ProviderHistory } from "./provider-history";

const quote = (slug: string, amount: number, basis = "live_public") => ({
  providerSlug: slug, providerName: slug, recipientAmount: amount, basis, rate: 1, midMarketRate: 1,
  fee: null, feeCurrency: null, category: "transfer", sourceUrl: null,
});
const route = { from: "GBP", to: "EUR", amount: 1000 };
const history: ProviderHistory = { ...route, profile:"business", amounts:[1000], requested: 1250, recordedDays: 3,
  reference: { source: "test", sourceUrl: "" },
  days: [
    { date:"2026-12-10", midMarketRate:1,midMarket:1000,quotes:[quote("B",980),quote("A",990),quote("A",910),quote("promo",1030,"market_estimate")] },
    { date:"2026-12-11", midMarketRate:1,midMarket:1000,quotes:[] },
    { date:"2026-12-12", midMarketRate:null,midMarket:null,quotes:[quote("A",995),quote("B",995,"published")] },
    { date:"2026-12-13", midMarketRate:1,midMarket:1000,quotes:[quote("=formula",990)] },
  ]
};

describe("provider intelligence", () => {
  it("counts each provider once per day and excludes cross-source comparisons", () => {
    const report = summarize(history,"both");
    expect(report.covered).toBe(3);
    expect(report.days[1]?.rows).toEqual([]);
    expect(report.stats).toHaveLength(3);
    expect(report.stats.find(x => x.latest.slug === "A")).toMatchObject({ mean:100, leads:1, contested:1 });
    expect(report.stats.find(x => x.latest.slug === "B")).toMatchObject({ mean:200, leads:0, contested:1 });
    expect(report.stats[0]?.contested).toBe(0);
  });
  it("chooses direct quotes before higher aliases and tariffs, and scores ties per source", () => {
    const savedAt = "2026-12-10T10:30:00.000Z";
    const quotes = [quote("market:a",999),quote("a",1000,"published"),{...quote("a",970),savedAt},quote("b",970),
      quote("c",995,"published"),quote("d",980,"published")];
    const daily = (list: typeof quotes) => summarize({
      ...history,days:[{...history.days[0]!,quotes:list}],
    },"both");
    const result = daily(quotes);
    expect(result).toEqual(daily([...quotes].reverse()));
    expect(result.days[0]!.rows.map(row=>row.payout)).toEqual([995,980,970,970]);
    expect(result.days[0]!.rows.find(row=>row.slug==="a")?.savedAt).toBe(savedAt);
    expect(result.stats.map(p=>[p.latest.slug,p.contested,p.leads])).toEqual([
      ["c",1,1],["d",1,0],["a",1,1],["b",1,1],
    ]);
  });
  it("preserves missing references and ignores unselected sources", () => {
    const report = summarize(history,"published");
    expect(report.covered).toBe(1);
    expect(report.stats[0]).toMatchObject({ mean:null, contested:0, leads:0 });
    expect(summarize(history,"live_public").stats.find(x => x.latest.slug === "A")?.contested).toBe(1);
  });
  it("exports observed amounts, protects spreadsheet cells and skips estimated rows", () => {
    const csv = observationsCsv(history,summarize(history,"both"));
    expect(csv).toContain('"1000"');
    expect(csv).not.toContain("1250");
    expect(csv).not.toContain("promo");
    expect(csv).toContain("'=formula");
  });
});

describe("comparison embeds", () => {
  it("keeps saved links usable while offering Railor transfer designs", () => {
    expect(layouts).toEqual(["list", "tape", "calculator", "gaps", "compare", "cost", "recurring", "ticker", "chart"]);
    for (const [old, current] of [["spotlight", "calculator"], ["breakdown", "compare"]]) {
      expect(widgetConfig.parse({ ...route, theme: "light", layout: old }).layout).toBe(current);
    }
  });
  it("only accepts supported inputs, stripping arbitrary properties", () => {
    expect(widgetConfig.parse({ ...route, theme:"dark", secret:"private" })).toEqual({ ...route, theme:"dark", profile:"personal", layout:"list" });
    expect(widgetConfig.safeParse({ ...route, theme:"dark", layout:"custom" }).success).toBe(false);
    expect(widgetConfig.parse({...route,theme:"light",profile:"business"}).profile).toBe("business");
    expect(widgetConfig.safeParse({...route,theme:"dark",profile:"admin"}).success).toBe(false);
    for (const bad of [{amount:0},{amount:0.001},{amount:1.001},{amount:Infinity},{amount:10000001},{to:"GBP"},{from:"ZZZ"}]) {
      expect(validRoute({ ...route,...bad })).toBe(false);
    }
    expect(widgetConfig.safeParse({ ...route, theme:"custom" }).success).toBe(false);
  });
  it.each(layouts)("keeps the %s prompt and skill in sync without raw embed code", layout => {
    const config = widgetConfig.parse({ ...route, layout, theme: "dark", profile: "business" });
    const origin = "https://www.railor.xyz";
    const id = "70d5c6bf-88e4-484e-abe3-1bd8efbc2300";
    const prompt = widgetPrompt(origin, config, id);
    expect(prompt).toContain(designs[layout].instruction);
    expect(prompt).toContain("dark theme for business transfers starting at 1000 GBP → EUR");
    expect(prompt).toContain(origin + "/embed/compare/" + id);
    expect(prompt).toContain("Do not recreate the UI");
    expect(widgetPrompt(origin, config)).toContain("Wait for the published URL");
    expect(prompt).toContain(designs[layout].width + "px");
    expect(prompt).not.toContain("<iframe");
    expect(widgetSkill(origin, config, id)).toContain(prompt);
    expect(widgetSkill(origin, config)).not.toContain("/embed/compare/");
  });
  it("provides a sending profile", () => {
    expect(Object.fromEntries(priceParams(route,"personal"))).toMatchObject({ country:"GB", direction:"send", profile:"personal", purpose:"personal" });
  });
});
