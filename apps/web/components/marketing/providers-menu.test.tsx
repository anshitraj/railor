import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { BusinessMenu, ProvidersMobileGroups } from "./providers-menu";

vi.mock("../app/provider-logo", () => ({ ProviderLogo: () => null }));

it("groups the directory and FX monitor under Business on desktop and mobile", () => {
  for (const Menu of [BusinessMenu, ProvidersMobileGroups]) {
    const html = renderToStaticMarkup(<Menu onPick={() => {}} />);
    expect(html).toContain('href="/app/business"');
    expect(html).toContain('href="/app/directory"');
    for (const tool of ["fx", "intelligence", "payroll", "audit", "saved"]) {
      expect(html.split(`href="/app/${tool}"`)).toHaveLength(2);
    }
    expect(html).not.toContain('href="/app/freelancer"');
    expect(html).not.toContain("Check a transfer");
    expect(html).toContain('href="/coverage"');
    expect(html).not.toContain('href="/docs/mcp"');
  }
});
