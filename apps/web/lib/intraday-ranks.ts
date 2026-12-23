import { destinationFor, HOUR, legacyPlan, originFor, planned, ticketId } from "./collection-plan";
import { groupKey, matchedGroups, type Observation, type WindowRecord } from "./intraday";
import { currencyUnit, quoteChecks } from "./quote-evidence";

function scheduleFor(record: WindowRecord) {
  const { ticket, schedule, capturedAt } = record.payload;
  const plan = schedule ? planned(ticket) : legacyPlan(ticket);
  if (!plan || (schedule && (plan.every !== schedule.every || plan.offset !== schedule.offset))) return null;
  const stamp = Date.parse(record.slot);
  const lag = Date.parse(capturedAt) - stamp;
  return stamp % HOUR === 0 && (stamp / HOUR) % plan.every === plan.offset &&
    lag >= 0 && lag < HOUR ? plan : null;
}

/** A change in the provider list, product or evidence can move a rank without
 * any repricing. Compare two complete, adjacent checks of the same group.
 * This is a read-time comparison, independent of alerts and delivery grants.
 */
export function intradayRanks(before: WindowRecord | undefined, after: WindowRecord, terms: Observation) {
  if (!before || terms.offer !== "unmarked") return null;
  const a = before.payload, b = after.payload;
  const plan = scheduleFor(after), previousPlan = scheduleFor(before);
  if (!plan || !previousPlan || plan.every !== previousPlan.every ||
      Date.parse(after.slot) - Date.parse(before.slot) !== plan.every * HOUR ||
      Math.abs(Date.parse(b.capturedAt) - Date.parse(a.capturedAt) - plan.every * HOUR) > 15 * 60_000 ||
      ticketId(a.ticket) !== ticketId(b.ticket) || a.direction !== "send" || b.direction !== "send" ||
      a.origin !== b.origin || a.destination !== b.destination ||
      b.origin !== originFor(b.ticket) || b.destination !== destinationFor(b.ticket) ||
      !a.reference?.source || a.reference.source !== b.reference?.source) return null;
  const key = groupKey(terms);
  const cohort = (record: WindowRecord) =>
    matchedGroups(record.payload.rows).find(group => groupKey(group[0]!) === key);
  const old = cohort(before), current = cohort(after);
  if (!old || !current || old.length !== current.length) return null;
  const unique = (group: Observation[]) =>
    new Set(group.map(q => q.slug.trim().toLowerCase())).size === group.length;
  if (!unique(old) || !unique(current)) return null;
  const unit = currencyUnit(b.ticket.to);
  if (!(unit > 0)) return null;
  const rank = (group: Observation[], q: Observation) =>
    1 + group.filter(p => Math.round(p.payout / unit) > Math.round(q.payout / unit)).length;
  const rows = [];
  for (const quote of current) {
    const prior = old.find(q => q.slug === quote.slug);
    if (!prior || !quote.product.trim() || prior.product !== quote.product ||
        prior.feeCurrency !== quote.feeCurrency || prior.eligibility !== quote.eligibility ||
        prior.checkoutCredit || quote.checkoutCredit ||
        !(Date.parse(prior.observedAt) < Date.parse(quote.observedAt))) return null;
    const earlier = quoteChecks(before, prior, Date.parse(a.capturedAt));
    const latest = quoteChecks(after, quote, Date.parse(b.capturedAt));
    if (earlier.reasons.length || latest.reasons.length || !earlier.source ||
        earlier.source.host !== latest.source?.host) return null;
    rows.push({
      slug: quote.slug, name: quote.name, before: rank(old, prior), now: rank(current, quote),
      documented: quote.eligibility === "documented",
    });
  }
  return { rows, previousId: before.id, previousAt: a.capturedAt };
}
