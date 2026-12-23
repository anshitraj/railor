import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { AgentAnswer } from "../../../lib/agent/engine";
import { AnswerView, type Turn } from "./ask-agent";
import { transferGuide } from "./transfer-guide";
import { providerSummary } from "./payout-display";

const question = "I need to send money from USA to India to my grandmother";
const turn: Turn = { id: "guide", question, mode: "standard", deep: false, ultron: false, status: "done", statusText: "", assumptions: [], agents: [] };
const answer: AgentAnswer = {
  headline: "WorldRemit for USD to INR (₹85,040.25 on $1,000, 0.33% total cost)",
  summary: "Personal bank transfer.", summaryStatus: "verified", recommendation: null,
  options: [{ name: "WorldRemit", slug: "worldremit", status: "verified", receives: null, speed: null, note: null, cost: null, evidence: ["E1"] }],
  claims: [], warnings: [], unknowns: [], followUps: [], dropped: 0,
  evidence: [{id:"E1",kind:"railor",title:"Synthetic",snippet:"",observedAt:null,url:null}],
};
const render = (data: AgentAnswer) => renderToStaticMarkup(<AnswerView turn={turn} answer={data} onFollowUp={() => {}} />);

describe("Metabolic transfer guides", () => {
  it("uses checked historical payout pairs without counting mentions or inventing a winner", () => {
    const html = render(answer);
    expect(html).toContain("85,040.25 INR");
    expect(html).toContain("Recipient gets for 1,000 USD");
    expect(html).toContain("How to send with WorldRemit");
    expect(html).toContain("Continue to WorldRemit");
    expect(html).toContain("IFSC");
    expect(html).not.toMatch(/Most arrives|1 provider compared/);
    const missing = render({ ...answer, headline: "No reliable payout yet" });
    expect(missing).not.toContain("Recipient gets");
    expect(render({ ...answer, summaryStatus: "unverified" })).not.toContain("Recipient gets");
  });
  it("keeps a single guide when the provider has both a recommendation and a breakdown", () => {
    const html = render({ ...answer,
      comparison: { from: "USD", to: "INR", amount: 1000, providerCount: 4 },
      recommendation: { name: "WorldRemit", slug: "world-remit", text: "Bank deposit", status: "verified", evidence: ["E1"] },
    });
    expect(html.match(/How to send with WorldRemit/g)).toHaveLength(1);
    expect(html.match(/Continue to WorldRemit/g)).toHaveLength(1);
    expect(html).toContain("4 providers compared · 1 shown");
    expect(providerSummary({...answer,options:[...answer.options,...answer.options]})).toBe("1 provider shown");
  });
  it.each([
    ["worldremit", "worldremit.com", "branch"], ["wise", "wise.com", "Transactions"],
    ["remitly", "remitly.com", "delivery speed"], ["western-union", "westernunion.com", "MTCN"],
    ["taptap-send", "taptapsend.com", "Confirm Transfer"], ["ria", "riamoneytransfer.com", "order number"],
    ["xoom", "xoom.com", "PayPal"], ["xe", "xe.com", "You send"],
  ])("links %s steps only to provider documentation", (slug, domain, detail) => {
    const guide = transferGuide(slug, question, answer)!;
    expect(guide.steps.join(" ")).toContain(detail);
    expect(guide.sources.length).toBeGreaterThan(0);
    for (const [,href] of guide.sources) {
      const url = new URL(href);
      expect(url.protocol).toBe("https:");
      expect(url.hostname === domain || url.hostname.endsWith("." + domain)).toBe(true);
    }
  });
  it("does not assume India for other routes or show sending instructions on unrelated questions", () => {
    const other = {...answer,headline:"GBP to EUR"};
    expect(transferGuide("wise","Send GBP to EUR",other)?.steps.join(" ")).not.toContain("IFSC");
    expect(transferGuide("ria","Send GBP to EUR",other)).toBeNull();
    expect(transferGuide("unknown",question,answer)).toBeNull();
    for(const q of ["What are Wise fees?", "How do I receive a transfer?", "Send to a UPI ID", "Send for cash pickup"]) {
      expect(transferGuide("wise",q,answer)).toBeNull();
    }
  });
});
