import { expect, it, vi } from "vitest";
import { basicAnswer } from "./basic";
import { MCP_PROMPTS } from "../mcp-prompts";

const conversion = vi.hoisted(() => vi.fn());
vi.mock("../public-conversion", () => ({ publicConversionRate: conversion }));

const run = vi.hoisted(() => vi.fn());
const workspace = { name: null, entityCountry: "IN", targetCountries: [], settlementCurrencies: [], interests: [], building: "personal" } as const;
vi.mock("../pricing", () => ({ parsePriceQuery: (input: { amount: string }) => ({ ...input, amount: Number(input.amount) }), runPriceCheck: run }));

it("answers the suggested freelancer question without inventing the missing withdrawal cost", async () => {
  run.mockClear();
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

it.each([
  ["Which payment provider is best?", "What transfer"],
  ["Which provider is cheapest for USD to INR?", "What transfer"],
  ["Can you check currency conversion?", "Which currencies"],
  ["Which payment gateway is best?", "registered"],
])("asks for transfer details without pricing an invented amount (%s)", async (question, expected) => {
  run.mockClear();
  const answer = await basicAnswer(question!, { ...workspace, targetCountries: [], settlementCurrencies: [], interests: [] });
  expect(answer.headline).toContain(expected);
  expect(answer.recommendation).toBeNull();
  expect(run).not.toHaveBeenCalled();
});

it("converts before fees from a dated source without calling transfer providers", async () => {
  run.mockClear();
  conversion.mockReset().mockResolvedValue({ rate: 1.25, source: "Example official rate", sourceUrl: "https://example.test",
    publishedOn: "2026-01-01", observedAt: "2026-01-02T12:00:00Z" });
  const profile = { ...workspace, targetCountries: [], settlementCurrencies: [], interests: [] };
  const answer = await basicAnswer(MCP_PROMPTS[1]!.description, profile);
  expect(conversion).toHaveBeenCalledWith("GBP", "EUR");
  expect(answer.summary).toContain("625 EUR before fees");
  expect(answer.summary).toContain("published 2026-01-01");
  expect(answer.evidence[0]?.url).toBe("https://example.test");
  expect((await basicAnswer("Check the GBP to EUR exchange rate", profile)).summary).toContain("1.25 EUR before fees");
  conversion.mockResolvedValueOnce(null);
  expect((await basicAnswer("Convert 500 GBP to EUR", profile)).summary).toContain("No current reference rate");
  expect(run).not.toHaveBeenCalled();
});

it.each([
  ["best_provider", "USD", "PHP", "US", "send", "personal"],
  ["client_invoice", "USD", "INR", "IN", "receive", "business"],
  ["supplier_payment", "GBP", "NGN", "GB", "send", "business"],
  ["bank_delivery", "PHP", "GBP", "PH", "send", "business"],
])("recognizes the direction and account for %s", async (name, from, to, country, direction, profile) => {
  run.mockReset().mockResolvedValue({ input: { amount: 500 }, rows: [], reference: null });
  const question = MCP_PROMPTS.find(item => item.name === name)!.description;
  await basicAnswer(question, { ...workspace, targetCountries: [], settlementCurrencies: [], interests: [] });
  expect(run.mock.calls[0]?.[1]).toMatchObject({ country, from, to, direction, profile });
});

it("uses both named currencies and keeps business days out of the account type", async () => {
  run.mockReset().mockResolvedValue({ input: { amount: 500 }, rows: [], reference: null });
  await basicAnswer("Compare providers for 500 GBP to EUR in 2 business days", { ...workspace, targetCountries: [], settlementCurrencies: [], interests: [] });
  expect(run.mock.calls[0]?.[1]).toMatchObject({ amount: 500, from: "GBP", to: "EUR", profile: "personal", destinationCountry: "DE" });
});

it("respects a named destination and decimal commas", async () => {
  run.mockReset().mockResolvedValue({ input: { amount: 12.5 }, rows: [] });
  await basicAnswer("Convert 12,50 GBP to EUR for a friend in France", { ...workspace, targetCountries: [], settlementCurrencies: [], interests: [] });
  expect(run.mock.calls[0]?.[1]).toMatchObject({ amount: 12.5, country: "GB", destinationCountry: "FR" });
});

it("compares like-for-like methods and never calls a card-versus-bank payout the winner", async () => {
  const price = (name: string, payout: number, payIn: string) => ({
    providerSlug: name.toLowerCase(), providerName: name, recipientAmount: payout, basis: "published",
    feeAmount: 1, partial: false, costComplete: true, observedMethods: { payIn, payOut: "Bank deposit" },
    observedAt: new Date().toISOString(), source: { label: "Example" }, notes: [],
  });
  for (const payIn of ["Card", "Bank transfer"]) {
    run.mockReset().mockResolvedValue({ input: { amount: 500 }, rows: [price("Alpha", 490, "Bank transfer"), price("Beta", 480, payIn)] });
    const answer = await basicAnswer("Which provider is best for 500 USD to EUR?", { ...workspace, targetCountries: [], settlementCurrencies: [], interests: [] });
    expect(answer.summary).toContain(payIn === "Card" ? "Payment methods differ" : "Alpha has the highest comparable payout");
    if (payIn === "Card") expect(answer.summary).not.toContain("highest");
  }
});

it("does not present an expired conversion or duplicate methods as competing providers", async () => {
  const row = { providerSlug: "example", providerName: "Example", basis: "published", recipientAmount: 1000,
    feeAmount: 1, notes: [], observedAt: new Date().toISOString(), source: { label: "Example" } };
  run.mockReset().mockResolvedValue({ input: { amount: 500 }, rows: [row, { ...row, recipientAmount: 980 }],
    reference: { observedAt: "2020-01-01T00:00:00Z", rate: 99, source: "Expired" } });
  const answer = await basicAnswer("Which provider is best for 500 USD to INR?", { ...workspace, targetCountries: [], settlementCurrencies: [], interests: [] });
  expect(answer.options).toHaveLength(1);
  expect(answer.summary).not.toMatch(/highest|Expired/);
  expect(answer.summary).toContain("Only one");
});
