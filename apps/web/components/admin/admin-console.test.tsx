import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { AdminLoginForm } from "./admin-login-form";
import { ToolsDirectory } from "./tools-directory";
import { ADMIN_TOOLS } from "../../lib/admin-tools";

describe("AdminLoginForm", () => {
  it("renders operator sign-in gate with OAuth, email form, and admin.railor.xyz branding", () => {
    const html = renderToStaticMarkup(
      <AdminLoginForm
        returnTo="/admin"
        onAdminHost
        mainOrigin="https://www.railor.xyz"
        oauth={{ google: true, github: true }}
      />,
    );

    expect(html).toContain("Operator Gate");
    expect(html).toContain("admin.railor.xyz");
    expect(html).toContain("Sign in to Railor Admin");
    expect(html).toContain("Continue with Google");
    expect(html).toContain("Continue with GitHub");
    expect(html).toContain("Send operator sign-in link");
  });

  it("renders a switch-account guard when a non-operator is already signed in", () => {
    const html = renderToStaticMarkup(
      <AdminLoginForm
        returnTo="/admin"
        onAdminHost
        mainOrigin="https://www.railor.xyz"
        oauth={{ google: true, github: false }}
        signedInEmail="customer@example.com"
      />,
    );

    expect(html).toContain("Operator access required");
    expect(html).toContain("customer@example.com");
    expect(html).toContain("Sign out");
    expect(html).toContain("https://www.railor.xyz/app");
  });
});

describe("ToolsDirectory", () => {
  it("lists all built Railor tools with subdomain-aware hrefs and live pending badges", () => {
    const html = renderToStaticMarkup(
      <ToolsDirectory
        onAdminHost
        mainOrigin="https://www.railor.xyz"
        badges={{ unknownPayments: 3, pendingReview: 7, newsDrafts: 2, discoveryPending: 4 }}
      />,
    );

    expect(html).toContain(`All (${ADMIN_TOOLS.length})`);
    expect(html).toContain("Payments Ops &amp; Kill Switch");
    expect(html).toContain("Ask Metabolic / Switchman AI");
    expect(html).toContain("3D Global Corridor Globe");
    expect(html).toContain("3 pending");
    expect(html).toContain("7 pending");
    // On admin.railor.xyz, admin consoles use clean root paths and workspace tools link to mainOrigin
    expect(html).toContain('href="/payments"');
    expect(html).toContain('href="https://www.railor.xyz/app/ask"');
    expect(html).toContain('href="https://www.railor.xyz/app/map"');
  });
});
