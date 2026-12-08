import { describe, expect, it } from "vitest";
import type { PriceRow } from "@railor/core";
import { headlineRows } from "./headline-price";

type Row = Pick<PriceRow, "providerSlug" | "recipientAmount" | "publicOffer">;

const regular = (providerSlug: string, recipientAmount: number | null): Row => ({ providerSlug, recipientAmount });
const offer = (providerSlug: string, recipientAmount: number | null): Row => ({
  providerSlug,
  recipientAmount,
  publicOffer: { kind: "first_transfer", fundingMethod: "US bank account", payoutMethod: "Bank deposit", displayUntil: "2026-12-10T00:00:00Z" },
});
const slugs = (rows: Row[]) => rows.map((row) => row.providerSlug);

describe("the rows a headline figure may come from", () => {
  it("leaves out an offer while a regular price exists, however much more the offer pays", () => {
    expect(slugs(headlineRows([offer("promo", 92_950), regular("steady", 92_100)]).quotes)).toEqual(["steady"]);
  });

  it("prefers a regular dated estimate to a current offer", () => {
    const headline = headlineRows([offer("promo", 92_950)], [regular("estimate", 91_000)]);
    expect(headline.quotes).toEqual([]);
    expect(slugs(headline.estimates)).toEqual(["estimate"]);
  });

  it("falls back to offers when there is no regular price", () => {
    expect(slugs(headlineRows([offer("a", 92_950), offer("b", 92_000)]).quotes)).toEqual(["a", "b"]);
  });

  it("does not count a row without an amount as a regular price", () => {
    expect(slugs(headlineRows([regular("unpriced", null), offer("promo", 92_950)]).quotes)).toEqual(["unpriced", "promo"]);
  });
});
