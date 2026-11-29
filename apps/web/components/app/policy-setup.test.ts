import { describe, expect, it } from "vitest";
import { PolicyRules } from "@railor/types";
import { RULE_TEMPLATES, applyRuleTemplate, formatBps, formatHours, formatMinutes, matchingTemplate, parsePolicyRules, ruleSentences } from "./policy-setup";

describe("company rules setup", () => {
  it("offers templates that are valid rules and recognises each one", () => {
    for (const template of RULE_TEMPLATES) {
      expect(PolicyRules.strict().safeParse(template.rules).success).toBe(true);
      expect(matchingTemplate(PolicyRules.parse(template.rules))).toBe(template.id);
    }
  });
  it("changes only switches and amounts when a template is chosen", () => {
    const existing = { maximumEtaMinutes: 60, humanApprovalAboveAmount: 4500, providerDenylist: ["circle"], deniedAssets: ["USDT"], minimumObservedReliability: 0.9 };
    const updated = applyRuleTemplate(existing, "starter");
    expect(updated).toMatchObject({ providerDenylist: ["circle"], deniedAssets: ["USDT"], minimumObservedReliability: 0.9 });
    expect(updated.humanApprovalAboveAmount).toBeUndefined();
    expect(updated.maximumEtaMinutes).toBeUndefined();
    expect(matchingTemplate(updated)).toBe("starter");
    expect(applyRuleTemplate(updated, "strict")).toMatchObject({ requireLiveQuote: true, humanApprovalAboveAmount: 1000, providerDenylist: ["circle"] });
  });
  it("does not call edited rules a template", () => {
    expect(matchingTemplate({ ...applyRuleTemplate({}, "approver"), humanApprovalAboveAmount: 4500 })).toBeNull();
    expect(matchingTemplate({})).toBeNull();
  });
  it("describes rules in plain sentences", () => {
    const sentences = ruleSentences({ humanApprovalAboveAmount: 10000, requireExactRouteEvidence: true, maximumEvidenceAgeHours: 168, maximumKnownCostBps: 50, maximumEtaMinutes: 90, providerDenylist: ["wise"], allowAggregators: true },
      (slug) => slug === "wise" ? "Wise" : slug);
    expect(sentences).toEqual([
      "Payments above 10,000 need a teammate's approval",
      "Only routes Railor has verified",
      "Route information must be newer than 7 days",
      "Fees can't be more than 0.5%",
      "Delivery can't take longer than 90 minutes",
      "Never these providers: Wise",
    ]);
    expect(ruleSentences({})).toEqual([]);
  });
  it("formats limits in the largest whole unit", () => {
    expect([formatHours(24), formatHours(36), formatMinutes(15), formatMinutes(60), formatMinutes(2880), formatBps(0), formatBps(25)])
      .toEqual(["1 day", "36 hours", "15 minutes", "1 hour", "2 days", "0%", "0.25%"]);
  });
  it("validates advanced JSON against the same rule types as saving", () => {
    for (const input of ['[]', '{"requireLiveQuote":"yes"}', '{"maximumKnownCostBps":-5}', '{"maximumEvidenceAgeHours":1.5}', '{"maximumEtaMinutes":0}', '{"madeUpRule":true}', '{']) {
      expect(parsePolicyRules(input).error).toBeTruthy();
    }
    const valid = parsePolicyRules('{"maximumKnownCostBps":0,"requireLiveQuote":true}');
    expect(valid.error).toBeUndefined();
    expect(valid.rules).toMatchObject({ maximumKnownCostBps: 0, requireLiveQuote: true });
  });
});
