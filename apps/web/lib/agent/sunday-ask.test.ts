import { describe, expect, it } from "vitest";
import { sundayAsk, type SundayAsk } from "./sunday-ask";

const CASES: Record<SundayAsk, string[]> = {
  clients: [
    "Find clients for our payout API in Africa",
    "We're a stablecoin off-ramp in Nigeria. Who would buy from us?",
    "Which companies need CDF collection in DR Congo? Find us leads.",
    "Who should we sell our KYC API to in MENA?",
    "Get me 10 potential customers for our cross-border payments API with contacts",
    "Which neobanks in LatAm could use our USD accounts?",
    "Which remittance apps sending to the Philippines could use our payout rails?",
    "Who are the best leads for our card issuing product in Europe?",
    "We need more clients for our on-ramp",
  ],
  build: [
    "We are launching a neobank in the UAE. What do we need and who can provide it?",
    "Which BaaS providers can give us virtual USD accounts for users in India?",
    "Who can issue Visa cards for a stablecoin neobank in LatAm?",
    "Which KYC vendors cover Nigeria and Kenya?",
    "Who offers IBANs by API in Europe for a startup?",
    "Best sponsor banks in the US for a fintech neobank",
    "How do we add USDC accounts and local payouts in Brazil?",
    "Which card issuer processors work with stablecoin wallets?",
    "We want to offer yield on stablecoins to users in Argentina. Who can power it?",
    "Which custody and wallet providers should a neobank in Singapore use?",
  ],
  partner: [
    "Who can off-ramp USDC to ILS in Israel?",
    "Who can pay out to M-Pesa in Kenya by API?",
    "Need a payin partner for Pakistan",
    "Which companies support BRL PIX on-ramp?",
    "Is there a licensed payout provider for Egypt?",
    "Compare Bridge, BVNK and Yellow Card for stablecoin payouts to Nigeria",
    "Which companies can off-ramp USDC to ILS in Israel, and how do we reach them?",
  ],
  research: [
    "What licence do we need to run a neobank in the UK?",
    "How do we join Circle Payments Network?",
    "Is Fonbnk licensed?",
    "Do we need a money transmitter licence in Texas?",
    "Who is Yellow Card?",
  ],
  price: [
    "We are Wise. Where do we lose on USD to INR?",
    "Who changed fees on GBP to INR this month?",
    "Who is the price leader on USD to INR for freelancers?",
    "Who offers the best rate on USD to INR?",
    "What do our users complain about with KYC?",
    "Did Revolut launch virtual accounts in India?",
    "How do we compare with our competitors?",
    "Give me a competitive brief on Wise",
    "We are Skydo. What should our team do this week?",
  ],
  gateway: ["Which payment gateway is cheapest for a SaaS in India?", "Who can accept UPI for our prop firm?"],
  contact: ["How do we reach Yellow Card?", "Can you get their contacts?"],
};

describe("sundayAsk", () => {
  for (const [kind, questions] of Object.entries(CASES)) {
    it.each(questions)(`${kind}: %s`, (question) => expect(sundayAsk(question)).toBe(kind));
  }

  it("keeps the kind of the question a short follow-up continues", () => {
    const history = [{ question: "Who can off-ramp USDC to ILS in Israel?" }];
    expect(sundayAsk("What about Jordan?", history)).toBe("partner");
    expect(sundayAsk("And for Kenya?", [{ question: "Find clients for our payout API in Africa" }])).toBe("clients");
  });

  it("does not carry the earlier kind onto a new price question", () => {
    expect(sundayAsk("And who is cheapest on fees?", [{ question: "Find clients for our payout API" }])).toBe("price");
  });

  it("does not read a customer as a sales lead", () => {
    expect(sundayAsk("Show me complaints from Wise customers")).toBe("price");
    expect(sundayAsk("We need KYC for our customers in Ghana")).toBe("build");
  });
});
