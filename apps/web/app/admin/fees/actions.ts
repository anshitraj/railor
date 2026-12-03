"use server";

import { revalidatePath } from "next/cache";
import { registerFeePages, reviewFeeChange, runFeeWatch } from "@railor/core";
import { auditLogs, getDb } from "@railor/database";
import { requireSession } from "../../../lib/auth";
import { feePages } from "../../../lib/fee-pages";
import { checkBurstLimit } from "../../../lib/rate-limit";

async function requireAdmin() {
  const session = await requireSession();
  if (!session.user.isAdmin) throw new Error("FORBIDDEN");
  return session;
}

async function audit(actorId: string, action: string, target: string, metadata: Record<string, unknown>) {
  const db = await getDb();
  await db.insert(auditLogs).values({ actorId, action, target, metadata });
}

export async function addFeePages(limit: number | null): Promise<{ message: string }> {
  const session = await requireAdmin();
  const result = await registerFeePages(feePages(), limit ? { limit } : {});
  await audit(session.user.id, "fee_watch.pages.added", "fee_watch", { added: result.added, missingProviders: result.missingProviders.length });
  revalidatePath("/admin/fees");
  const skipped = result.missingProviders.length ? ` ${result.missingProviders.length} providers aren’t in the database yet, so their pages were skipped.` : "";
  return { message: `Added ${result.added} pages (${result.already} already watched, ${result.remaining} still to add).${skipped}` };
}

export async function checkFeePagesNow(): Promise<{ message: string }> {
  const session = await requireAdmin();
  if (!checkBurstLimit(`admin:fee-watch:${session.user.id}`)) return { message: "Please wait a minute before checking again." };
  const result = await runFeeWatch({ limit: 10, budgetMs: 120_000 });
  if (result.status === "not_configured") return { message: "Set EXA_API_KEY or FIRECRAWL_API_KEY first." };
  await audit(session.user.id, "fee_watch.run", "fee_watch", { ...result });
  revalidatePath("/admin/fees");
  return { message: `Checked ${result.checked}: ${result.baseline} first readings, ${result.unchanged} unchanged, ${result.changed} changed, ${result.unreadable} unreadable. ${result.remaining} still due.` };
}

export async function answerFeeChange(id: string, decision: "real" | "ignored"): Promise<{ ok: boolean }> {
  const session = await requireAdmin();
  if (decision !== "real" && decision !== "ignored") return { ok: false };
  const ok = await reviewFeeChange(id, decision, session.user.id);
  if (ok) await audit(session.user.id, `fee_watch.change.${decision}`, id, {});
  revalidatePath("/admin/fees");
  return { ok };
}
