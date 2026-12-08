import { describe, expect, it } from "vitest";
import { canUseDirectory, PLAN_LIMITS, type Plan } from "./plans";

describe("provider directory access", () => {
  it("is closed to Free and open to every paid plan", () => {
    for (const plan of Object.keys(PLAN_LIMITS) as Plan[]) expect(canUseDirectory(plan, false)).toBe(plan !== "free");
  });
  it("is always open to operators", () => expect(canUseDirectory("free", true)).toBe(true));
});
