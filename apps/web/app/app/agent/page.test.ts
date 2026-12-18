import { describe, expect, it, vi } from "vitest";
import { ADMIN_TOOLS } from "../../../lib/admin-tools";
import AgentPage from "./page";

vi.mock("next/navigation", () => ({
  redirect: (path: string) => { throw new Error("redirect " + path); },
}));

describe("retired route finder", () => {
  it("redirects existing bookmarks to Ask Metabolic", () => {
    expect(() => AgentPage()).toThrow("redirect /app/ask");
  });

  it("keeps Metabolic as the only one of the two admin tools", () => {
    const paths = ADMIN_TOOLS.map(tool => tool.href);
    expect(paths).toContain("/app/ask");
    expect(paths).not.toContain("/app/agent");
  });
});
