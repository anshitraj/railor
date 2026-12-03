import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("../../app/app/compare/actions", () => ({
  refreshRouteComparison: vi.fn(),
  shareRouteComparison: vi.fn(),
}));

import type { RouteComparison } from "../../lib/route-comparison-model";
import { RouteComparisonResults } from "./route-comparison-results";

const generalComparison: RouteComparison = {
  mode: "general",
  request: { providers: ["airwallex", "skydo"], customerType: "business" },
  origin: null,
  destination: null,
  productLabel: null,
  checkedAt: "2026-12-03T10:00:00.000Z",
  candidates: [
    {
      slug: "airwallex",
      name: "Airwallex",
      category: "Business FX",
      website: "https://www.airwallex.com",
      verdict: "overview",
      reason: "Business FX and global accounts.",
      advantages: ["Publishes transparent fee schedules on its own site."],
      considerations: ["Add a From → To country route above to verify corridor eligibility."],
      facts: [
        { label: "Published fees", value: "0.50% FX margin on major currencies." },
        { label: "Onboarding time", value: "1–3 business days" },
      ],
      sources: [{ title: "Airwallex pricing", url: "https://www.airwallex.com/pricing", verifiedAt: null }],
      kyc: {
        scope: "Airwallex business accounts.",
        documents: ["Certificate of incorporation and beneficial owner photo ID."],
        documentsUrl: "https://help.airwallex.com/hc/en-gb/articles/900001757026-Eligibility-to-open-an-account",
        approvalLabel: "1–3 business days",
      },
    },
    {
      slug: "skydo",
      name: "Skydo",
      category: "India Export",
      website: "https://www.skydo.com",
      verdict: "overview",
      reason: "India export collections.",
      advantages: ["Free FIRA advertised."],
      considerations: [],
      facts: [
        { label: "Published fees", value: "$19 / $29 / 0.3% + 18% GST" },
        { label: "Onboarding time", value: "1–2 working days" },
      ],
      sources: [{ title: "Skydo pricing", url: "https://www.skydo.com/", verifiedAt: null }],
      kyc: {
        scope: "Skydo for Indian exporters.",
        documents: ["PAN card and Aadhaar card.", "GST registration certificate (if registered)."],
        documentsUrl: "https://www.skydo.com/",
        approvalLabel: "1–2 working days",
      },
    },
  ],
};

describe("RouteComparisonResults", () => {
  it("renders direct global provider-vs-provider comparison with KYC specimen images", () => {
    const markup = renderToStaticMarkup(<RouteComparisonResults comparison={generalComparison} />);
    expect(markup).toContain("Global provider comparison");
    expect(markup).toContain("Airwallex vs Skydo");
    expect(markup).toContain("Provider overview");
    expect(markup).toContain("KYC: 1–3 business days");
    expect(markup).toContain("/images/kyc-docs/business.webp");
    expect(markup).toContain("/images/kyc-docs/aadhaar.webp");
    expect(markup).toContain("/images/kyc-docs/pan.webp");
    expect(markup).toContain("/images/kyc-docs/gst.webp");
  });

  it("renders country flags and corridor verdict in route mode", () => {
    const routeComparison: RouteComparison = {
      ...generalComparison,
      mode: "route",
      request: { providers: ["airwallex", "skydo"], from: "US", to: "IN", customerType: "business" },
      origin: "United States",
      destination: "India",
      candidates: generalComparison.candidates.map(c => ({ ...c, verdict: "supported" })),
    };
    const markup = renderToStaticMarkup(<RouteComparisonResults comparison={routeComparison} />);
    expect(markup).toContain("United States");
    expect(markup).toContain("India");
    expect(markup).toContain("Coverage documented");
    expect(markup).not.toContain("Global provider comparison");
  });
});
