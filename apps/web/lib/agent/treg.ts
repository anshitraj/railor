import "server-only";
import { registrableDomain } from "@railor/core";
import { isRoleEmail } from "./contacts";

/**
 * Treg (https://treg.to) sells one API call at a time from many data providers.
 * Sunday uses one of them, Icypeas' role mailbox scan, when a company's own
 * pages show no address. It returns shared mailboxes such as sales@, never a
 * named person, and only the company's domain is sent. About $0.019 for a hit.
 *
 * Off until TREG_TOKEN is set.
 */

const BASE = "https://treg.to/call/";
const SURE = new Set(["ultra_sure", "very_sure", "sure"]);
const FINISHED = new Set(["FOUND", "DEBITED", "NOT_FOUND", "DEBITED_NOT_FOUND", "BAD_INPUT", "INSUFFICIENT_FUNDS", "ABORTED"]);
const POLLS = 4;

const token = () => process.env.TREG_TOKEN?.trim() || null;
export const tregConfigured = () => Boolean(token());

async function call(endpoint: string, body: Record<string, unknown>, signal?: AbortSignal): Promise<unknown> {
  const timeout = AbortSignal.timeout(8_000);
  const response = await fetch(`${BASE}${endpoint}`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-treg-token": token()! },
    body: JSON.stringify(body),
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
  });
  if (!response.ok) {
    // Treg's own refusals can name the team's balance: log the status only, show the user nothing.
    console.error(JSON.stringify({ event: "treg_call_failed", endpoint, status: response.status }));
    return null;
  }
  return response.json();
}

/** Shared business mailboxes a lookup holds for a company's domain; empty when none or not set up. */
export async function tregRoleEmails(website: string, signal?: AbortSignal, pauseMs = 2_000): Promise<string[]> {
  if (!token()) return [];
  const domain = registrableDomain(website);
  if (!domain.includes(".")) return [];
  try {
    const started = (await call("icypeas.companies.emails.role", { domainOrCompany: domain }, signal)) as { item?: { _id?: string } } | null;
    const id = started?.item?._id;
    if (!id) return [];
    for (let attempt = 0; attempt < POLLS && !signal?.aborted; attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, pauseMs));
      const read = (await call("icypeas.search.results.read", { id }, signal)) as {
        items?: Array<{ status?: string; results?: { emails?: Array<{ email?: string; certainty?: string }> } }>;
      } | null;
      const row = read?.items?.[0];
      if (!row?.status || !FINISHED.has(row.status)) continue;
      const found = (row.results?.emails ?? []).flatMap((entry) => {
        const address = entry.email?.toLowerCase();
        // The provider also guesses addresses; only ones it is sure of are passed on.
        return address && SURE.has(entry.certainty ?? "") && isRoleEmail(address) && registrableDomain(address.split("@")[1] ?? "") === domain ? [address] : [];
      });
      return [...new Set(found)].slice(0, 5);
    }
  } catch (error) {
    console.error(JSON.stringify({ event: "treg_call_failed", errorType: error instanceof Error ? error.name : "UnknownError" }));
  }
  return [];
}
