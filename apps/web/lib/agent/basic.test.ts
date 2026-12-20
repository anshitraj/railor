import { expect, it, vi } from "vitest";
import { basicAnswer } from "./basic";

const run = vi.hoisted(() => vi.fn());
vi.mock("../pricing", () => ({ parsePriceQuery: (input: { amount: string }) => ({ ...input, amount: Number(input.amount) }), runPriceCheck: run }));

it("answers the suggested freelancer question without inventing the missing withdrawal cost", async () => {
  const row = { providerSlug: "wise", providerName: "Wise", basis: "published", recipientAmount: 395000,
    feeAmount: 3, notes: [], observedAt: "2026-01-01", source: { label: "Example", url: "https://example.com" } };
  run.mockResolvedValue({ input: { amount: 5000 }, rows: [row, { ...row, providerSlug: "payoneer",
    providerName: "Payoneer", partial: true, missing: ["Account fee unknown"] }] });
  const answer = await basicAnswer("Compare Wise and Payoneer to receive 5,000 USD to INR as a freelancer in India. Include fees and delivery time.",
    { name: null, entityCountry: "IN", targetCountries: [], settlementCurrencies: [], interests: [], building: "personal" });
  expect(run.mock.calls[0]?.[1]).toMatchObject({ amount: 5000, profile: "freelancer", direction: "receive" });
  expect(answer.options.map(o => o.slug)).toEqual(["wise"]);
  expect(answer.unknowns).toContain("Payoneer · Account fee unknown");
  expect(answer.followUps).toHaveLength(1);
});
