import { expect, it } from "vitest";
import { onQuota, staticDuringOutage } from "./public-availability";

it("allows public copy only on a quota block and preserves migration failures", () => {
  expect(onQuota(false)({ code: "53000" })).toBe(false);
  expect(() => onQuota(false)(new Error("migrations pending"))).toThrow("migrations pending");
  expect(staticDuringOutage("/legal/terms")).toBe(true);
  expect(staticDuringOutage("/providers")).toBe(true);
  for (const path of ["/prices", "/coverage", "/changes", "/app/settings", "/providers/example"]) {
    expect(staticDuringOutage(path)).toBe(false);
  }
});
