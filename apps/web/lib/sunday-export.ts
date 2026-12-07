import type { CorridorStanding, PartnerSaving } from "./sunday-watch-rules";
import { toCsv } from "./sunday-watch-rules";

/**
 * Sunday's data as CSV for pricing teams' sheets, and as plain objects for the
 * /v1 API. One shape for both, so a column in the sheet means the same as the
 * field in the API.
 */

export const EXPORT_KINDS = ["alerts", "standing", "savings"] as const;
export type ExportKind = (typeof EXPORT_KINDS)[number];

export interface ExportAlert {
  observedOn: string;
  previousOn: string;
  kind: string;
  corridor: string;
  amount: string | number;
  providerSlug: string;
  providerName: string;
  beforeAmount: string | number | null;
  afterAmount: string | number | null;
  deltaBps: number | null;
  headline: string;
}

export function alertRecord(a: ExportAlert) {
  return {
    observed_on: a.observedOn,
    previous_on: a.previousOn,
    kind: a.kind,
    corridor: a.corridor,
    send_amount: Number(a.amount),
    provider_slug: a.providerSlug,
    provider_name: a.providerName,
    recipient_before: a.beforeAmount == null ? null : Number(a.beforeAmount),
    recipient_after: a.afterAmount == null ? null : Number(a.afterAmount),
    delta_bps: a.deltaBps,
    headline: a.headline,
  };
}

export function standingRecord(s: CorridorStanding) {
  return {
    observed_on: s.observedOn,
    corridor: s.corridor,
    send_amount: s.amount,
    providers_priced: s.providers,
    leader_slug: s.leader.slug,
    leader_name: s.leader.name,
    leader_recipient: s.leader.recipient,
    runner_up_name: s.runnerUp?.name ?? null,
    runner_up_recipient: s.runnerUp?.recipient ?? null,
    your_rank: s.company?.rank ?? null,
    your_recipient: s.company?.recipient ?? null,
    gap_to_leader_bps: s.gapBps,
    headroom_bps: s.headroomBps,
  };
}

export function savingRecord(s: PartnerSaving) {
  return {
    observed_on: s.observedOn,
    partner: s.partner,
    corridor: s.corridor,
    priced_amount: s.pricedAmount,
    partner_cost_bps: s.partnerBps,
    cheapest_provider: s.best.name,
    cheapest_cost_bps: s.best.bps,
    saving_bps: s.savingBps,
    monthly_saving: s.monthlySaving,
    annual_saving: s.annualSaving,
    currency: s.from,
  };
}

function csvOf<T extends Record<string, unknown>>(records: T[], header: Array<keyof T & string>): string {
  return toCsv(header, records.map((r) => header.map((h) => r[h] as string | number | null)));
}

export function exportCsv(kind: ExportKind, data: { alerts: ExportAlert[]; standing: CorridorStanding[]; savings: PartnerSaving[] }): string {
  if (kind === "alerts") {
    return csvOf(data.alerts.map(alertRecord), ["observed_on", "previous_on", "kind", "corridor", "send_amount", "provider_slug", "provider_name", "recipient_before", "recipient_after", "delta_bps", "headline"]);
  }
  if (kind === "standing") {
    return csvOf(data.standing.map(standingRecord), ["observed_on", "corridor", "send_amount", "providers_priced", "leader_slug", "leader_name", "leader_recipient", "runner_up_name", "runner_up_recipient", "your_rank", "your_recipient", "gap_to_leader_bps", "headroom_bps"]);
  }
  return csvOf(data.savings.map(savingRecord), ["observed_on", "partner", "corridor", "priced_amount", "partner_cost_bps", "cheapest_provider", "cheapest_cost_bps", "saving_bps", "monthly_saving", "annual_saving", "currency"]);
}
