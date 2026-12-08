import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

const load = vi.hoisted(() => ({ catalog: vi.fn(), provider: vi.fn(), allowed: vi.fn(async () => false) }));
const session = { user: { isAdmin: false }, organization: { id: "org" } };

vi.mock("./auth", () => ({ requireSession: async () => session, getSession: async () => session }));
vi.mock("./directory-access", () => ({ hasDirectoryAccess: load.allowed }));
vi.mock("./provider-directory-catalog", () => ({ loadDirectoryCatalog: load.catalog, loadDirectoryProviderBySlug: load.provider }));
vi.mock("./coming-soon", () => ({ isFeatureClosed: () => true }));
vi.mock("../components/app/directory/directory-browser", () => ({ DirectoryBrowser: () => null }));
vi.mock("../components/app/directory/directory-detail", () => ({ DirectoryDetailView: () => null }));
vi.mock("next/link", () => ({ default: ({ href, children }: { href: string; children: React.ReactNode }) => <a href={href}>{children}</a> }));

import DirectoryPage from "../app/app/directory/page";
import ProviderPage, { generateMetadata } from "../app/app/directory/[slug]/page";

const params = Promise.resolve({ slug: "wise" });

describe("directory pages for a Free workspace", () => {
  it("show the upgrade screen and load no directory data", async () => {
    const list = renderToStaticMarkup(await DirectoryPage({ searchParams: Promise.resolve({}) }));
    const one = renderToStaticMarkup(await ProviderPage({ params }));
    for (const html of [list, one]) {
      expect(html).toContain("Provider directory is on paid plans");
      expect(html).toContain("$2.99");
      expect(html).toContain('href="/app/upgrade"');
    }
    expect(await generateMetadata({ params })).toEqual({ title: "Provider directory" });
    expect(load.catalog).not.toHaveBeenCalled();
    expect(load.provider).not.toHaveBeenCalled();
  });

  it("load the directory once the workspace has access", async () => {
    load.allowed.mockResolvedValue(true);
    load.catalog.mockResolvedValue({ providers: [] });
    await DirectoryPage({ searchParams: Promise.resolve({}) });
    expect(load.catalog).toHaveBeenCalledOnce();
  });
});
