import { describe, expect, it, vi } from "vitest";
import { isRoleEmail } from "./contacts";
import { checkAnswer } from "./engine";
import { EvidenceLedger } from "./evidence";
import { sundayAsk } from "./sunday-ask";

vi.mock("server-only", () => ({}));
vi.mock("./tools", () => ({ declarationsFor: () => [], runTool: vi.fn() }));

function answerTo(question: string, history: Array<{ question: string; answer: string }> = []) {
  const ledger = new EvidenceLedger();
  const source = ledger.add({ kind: "web", title: "Example", url: "https://partners.circle.com/partner/example-pay", observedAt: null, content: "Example Pay lists Nigeria." });
  return checkAnswer(
    {
      headline: "Companies found",
      summary: "Ask them.",
      options: [{ name: "Example Pay", limits: "Business accounts only", note: "Lists Nigeria", evidence: [source.id] }],
      brief: { company: "Us", position: "behind", corridors: [], competitors: [], actions: [] },
    },
    ledger,
    question,
    "sunday",
    history,
  );
}

describe("the shape of a Sunday answer", () => {
  it.each([
    ["Who would buy from us?", "Companies to approach"],
    ["We are launching a neobank in the UAE. What do we need and who can provide it?", "Companies for each part"],
    ["Is Fonbnk licensed?", "Companies mentioned"],
  ])("%s lists companies under its own heading, with no position of your own", (question, title) => {
    const answer = answerTo(question);
    expect(answer.partnerList).toBe(true);
    expect(answer.listTitle).toBe(title);
    expect(answer.brief?.position).toBeNull();
    expect(answer.options[0]?.limits).toBe("Business accounts only");
  });

  it("does not split a question about one kind of vendor into parts", () => {
    const answer = answerTo("Which KYC vendors cover Nigeria and Kenya?");
    expect(answer.partnerList).toBe(true);
    expect(answer.listTitle).toBeUndefined();
  });

  it("adds the Circle directory's message form when a listed company has no address", () => {
    expect(answerTo("Who would buy from us?").options[0]?.note).toBe("Lists Nigeria. Message them through the Circle directory: https://partners.circle.com/partner/example-pay/contact");
  });

  it("keeps the price ranking and your position for a competitive question", () => {
    const answer = answerTo("We are Wise. Where do we lose on USD to INR?");
    expect(answer.partnerList).toBeUndefined();
    expect(answer.brief?.position).toBe("behind");
  });

  it("reads a short follow-up as the same kind of question", () => {
    const answer = answerTo("And for Kenya?", [{ question: "Who can off-ramp USDC in Nigeria?", answer: "Several." }]);
    expect(answer.partnerList).toBe(true);
    expect(answer.listTitle).toBeUndefined();
  });

  it.each([
    "Anyone do on/off ramping in Israel?",
    "Who can collect and pay out Congolese francs (CDF) by API?",
    "Which off-ramp providers cover Nigeria?",
  ])("%s is not a price question", (question) => expect(sundayAsk(question)).not.toBe("price"));

  it.each([
    "Which providers changed fees or FX margins on USD→INR over the last 90 days?",
    "Compare Skydo, DashX and Wise for Indian freelancers receiving USD — price, speed, KYC and complaints.",
    "Which rivals announced partnerships this quarter?",
  ])("%s stays a price question", (question) => expect(sundayAsk(question)).toBe("price"));
});

describe("a regulator's shared mailbox", () => {
  it.each(["licensing@example.gov", "new.applicants@example.gov", "fintech.office@example.gov"])("%s is shown", (address) => {
    expect(isRoleEmail(address)).toBe(true);
  });

  it("a person's address still is not", () => {
    expect(isRoleEmail("jane.licensing@example.gov")).toBe(false);
    expect(isRoleEmail("ravi.kumar@example.com")).toBe(false);
  });
});
