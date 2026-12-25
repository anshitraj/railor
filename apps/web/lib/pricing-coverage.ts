import "server-only";
import { inArray, sql } from "drizzle-orm";
import { getDb, pricingSourceReads as reads } from "@railor/database";
import { HOUR, schedule, ticketId, type Ticket } from "./collection-plan";
import { observedCoverage } from "./pricing-windows";
import { expectedSheetKind, scheduledSheetBanks, sheetBanks, sheetGroup, sheetGroups, sheetSlot } from "./public-rate-sheets";
import { feeBatchSize, watchedFees } from "./watched-fees";

// No customer selections, quote values, URLs or public-page contents leave
// this function. Reading never reserves a scan. Optional identifiers come
// exclusively from the fixed collection plan, never from the stored payload.
export async function publicPricingCoverage(now = Date.now(), details = false) {
  const hour = Math.floor(now / HOUR) * HOUR;
  const today = new Date(hour).toISOString().slice(0, 10);
  const fees = watchedFees.map(({ url, slug }, i) => ({ url, slug, index: i, day: today + ":fees:" + Math.floor(i / feeBatchSize) }));
  const slots = [hour, hour - HOUR].map(t => new Date(t).toISOString());
  const days = [...new Set([...fees.map(p => p.day),
    ...slots.flatMap(slot => sheetGroups.map(group => sheetSlot(slot, group)))])];
  const db = await getDb();
  const [pages, tickets] = await Promise.all([
    db.select({
      day: reads.day, url: reads.url,
      state: sql<string | null>`${reads.reading}->>'state'`,
      kind: sql<string | null>`${reads.reading}->>'kind'`,
      slug: sql<string | null>`${reads.reading}->>'slug'`,
    }).from(reads).where(inArray(reads.day, days)),
    observedCoverage(now),
  ]);

  const feePages = { date: today, expected: fees.length, priced: 0, unpriced: 0, missing: 0, pending: 0 };
  const feeIssues: Array<{ index: number; slug: string; state: "missing" | "pending" | "unpriced" }> = [];
  const bankIssues: Array<{ slot: string; slug: string; state: "pending" | "missing" }> = [];
  for (const { day, url, index, slug } of fees) {
    const page = pages.find(p => p.day === day && p.url === url);
    const state = !page ? "pending" : page.state === "priced" ? "priced" : page.state === "unpriced" ? "unpriced" : "missing";
    feePages[state]++;
    if (details && state !== "priced") feeIssues.push({ index, slug, state });
  }
  const active = scheduledSheetBanks();
  const banks = slots.map(slot => {
    const result = { slot, expected: active.length, parsed: 0, missing: 0, pending: 0 };
    for (const bank of active) {
      const { slug } = bank;
      const day = sheetSlot(slot, sheetGroup(bank));
      const entries = pages.filter(p => p.day === day && p.slug === slug);
      const state = !entries.length ? "pending" : entries.length === 1 && entries[0]?.kind === expectedSheetKind(bank) ? "parsed" : "missing";
      result[state]++;
      if (details && state !== "parsed") bankIssues.push({ slot, slug, state });
    }
    return result;
  });

  // Same funding, payout and offer cohort as the Pricing Intelligence view.
  // Count a ticket once even if its priority results in 24 checks a day.
  const index = new Map(tickets.map(t => [t.key, t]));
  function totals(profile: Ticket["profile"]) {
    const result = { planned: 0, captured: 0, paired: 0, checks: 0, pairedChecks: 0 };
    for (const { ticket } of schedule) {
      if (ticket.profile !== profile) continue;
      result.planned++;
      const row = index.get(ticketId(ticket));
      if (!row || row.checks <= 0) continue;
      result.captured++;
      if (row.matched > 0) result.paired++;
      result.checks += row.checks;
      result.pairedChecks += row.matched;
    }
    return result;
  }
  return {
    feePages, banks,
    ...(details ? { diagnostics: {
      feeIssues, bankIssues,
      pausedBanks: sheetBanks.filter(bank => !active.includes(bank)).map(bank => bank.slug),
      // Synthetic schedule keys only. Never forward the query row, which
      // can include a last-observed timestamp or unrelated historical keys.
      sampleCounts: schedule.map(({ ticket }) => {
        const key = ticketId(ticket);
        const current = index.get(key);
        return { key, checks: current?.checks ?? 0, pairedChecks: current?.matched ?? 0 };
      }),
    } } : {}),
    last24Hours: { until: new Date(hour).toISOString(), business: totals("business"), personal: totals("personal") },
  };
}
