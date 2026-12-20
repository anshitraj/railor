import { describe, expect, it } from "vitest";
import { createMetabolicReportEmail } from "./metabolic-report";

describe("createMetabolicReportEmail", () => {
  it("builds HTML and text report with inline Railor logo, Best Pick, provider rows, and escaped HTML", () => {
    const mail = createMetabolicReportEmail({
      to: "founder@example.com",
      userName: "Anshit Raj",
      question: "Best way to receive $10,000 USD in India <script>alert(1)</script>?",
      effort: "pro",
      seconds: 94.2,
      answer: {
        headline: "Skydo lands ₹9,26,818 for $10,000 USD",
        summary: "Flat $29 + 18% GST beats percentage fees at $10,000.",
        summaryStatus: "verified",
        recommendation: {
          name: "Skydo",
          slug: "skydo",
          text: "Lowest all-in cost with instant free e-FIRA.",
          evidence: ["E1"],
          status: "verified",
        },
        options: [
          {
            name: "Skydo",
            slug: "skydo",
            receives: "₹9,26,818",
            fee: "$34.22 incl. GST",
            fxRate: "0% FX margin",
            taxNote: "Free e-FIRA",
            cost: "$34.22",
            speed: "24 hours",
            note: "Flat tier.",
            evidence: ["E1"],
            status: "verified",
          },
        ],
        claims: [{ text: "18% GST applies only to the $29 fee.", evidence: ["E1"], status: "verified" }],
        warnings: [{ text: "Verify exact IEC / purpose code P0802.", evidence: ["E1"], status: "verified" }],
        unknowns: [],
        followUps: [],
        evidence: [{ id: "E1", kind: "railor", title: "Railor quote", url: "/app/prices", observedAt: "2026-12-05", snippet: "Skydo" }],
        dropped: 0,
      },
    });

    expect(mail.to).toBe("founder@example.com");
    expect(mail.subject).toContain("Metabolic (Research Pro): Skydo lands");
    expect(mail.text).toContain("Hi Anshit,");
    expect(mail.text).toContain("BEST PICK: Skydo");
    expect(mail.html).toContain("RESEARCH PRO · HIGH REASONING");
    expect(mail.html).toContain("₹9,26,818");
    expect(mail.html).not.toContain("<script>alert(1)</script>");
    expect(mail.html).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
    expect(mail.attachments).toHaveLength(1);
  });
});
