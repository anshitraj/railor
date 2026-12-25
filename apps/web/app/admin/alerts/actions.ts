"use server";

import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { auditLogs, getDb, providerAlerts } from "@railor/database";
import { requireSession } from "../../../lib/auth";
import { consumeLimit } from "../../../lib/rate-limit";
import { scanProviderNews } from "../../../lib/provider-news";

async function requireAdmin() {
  const session = await requireSession();
  if (!session.user.isAdmin) throw new Error("FORBIDDEN");
  return session;
}

const INTENTS = ["save", "approve", "dismiss", "resolve", "reopen"] as const;
type Intent = (typeof INTENTS)[number];
const STATUS: Record<Exclude<Intent, "save">, "live" | "dismissed" | "resolved" | "draft"> = { approve: "live", dismiss: "dismissed", resolve: "resolved", reopen: "draft" };

const text = (form: FormData, key: string, max: number) => String(form.get(key) ?? "").replace(/\s+/g, " ").trim().slice(0, max);
const codes = (form: FormData, key: string, length: 2 | 3) => [...new Set(text(form, key, 200).toUpperCase().split(/[\s,]+/).filter((code) => new RegExp(`^[A-Z]{${length}}$`).test(code)))];

/**
 * One form per alert: edit the wording and scope, then save, approve (show it
 * beside the provider's prices), dismiss, resolve or reopen. Approving is the
 * only way an alert reaches a price page.
 */
export async function updateProviderAlert(form: FormData) {
  const session = await requireAdmin();
  const id = String(form.get("alertId") ?? "");
  const intent = String(form.get("intent") ?? "") as Intent;
  if (!/^[0-9a-f-]{36}$/i.test(id) || !INTENTS.includes(intent)) throw new Error("Bad request");
  const db = await getDb();
  const [alert] = await db.select({ id: providerAlerts.id, status: providerAlerts.status }).from(providerAlerts).where(eq(providerAlerts.id, id)).limit(1);
  if (!alert) throw new Error("Alert not found");

  const fields = {
    providerSlug: text(form, "providerSlug", 64).toLowerCase().replace(/[^a-z0-9-]/g, "-") || undefined,
    providerName: text(form, "providerName", 80) || undefined,
    label: text(form, "label", 40) || undefined,
    title: text(form, "title", 140) || undefined,
    regime: text(form, "regime", 40) || undefined,
    detail: text(form, "detail", 700) || undefined,
    extra: text(form, "extra", 300) || null,
    severity: form.get("severity") === "alert" ? "alert" as const : "caution" as const,
    currencies: codes(form, "currencies", 3),
    countries: codes(form, "countries", 2),
    expiresAt: /^\d{4}-\d{2}-\d{2}$/.test(text(form, "expiresAt", 10)) ? new Date(`${text(form, "expiresAt", 10)}T23:59:59Z`) : null,
  };
  const status = intent === "save" ? undefined : STATUS[intent];
  const now = new Date();
  await db.update(providerAlerts).set({
    ...Object.fromEntries(Object.entries(fields).filter(([, value]) => value !== undefined)),
    ...(status ? { status, reviewedBy: session.user.id, reviewedAt: now } : {}),
    updatedAt: now,
  }).where(eq(providerAlerts.id, id));
  await db.insert(auditLogs).values({ actorId: session.user.id, action: `provider_alert.${intent}`, target: id, metadata: { from: alert.status, to: status ?? alert.status, providerSlug: fields.providerSlug ?? null } });
  revalidatePath("/admin/alerts");
}

/** Runs the news scan now instead of waiting for the server's 12-hour timer. Spends search and model credits. */
export async function runProviderNewsNow() {
  const session = await requireAdmin();
  if (!(await consumeLimit("provider-news-manual", session.user.id, 3, 60 * 60_000))) {
    return { ok: false as const, message: "Three manual scans an hour at most. The timer keeps running." };
  }
  const run = await scanProviderNews();
  const db = await getDb();
  await db.insert(auditLogs).values({ actorId: session.user.id, action: "provider_news.scan", target: "provider_alerts", metadata: { created: run.created.length, merged: run.merged, articles: run.articles, errors: run.errors.length } });
  revalidatePath("/admin/alerts");
  if (run.status !== "ok") return { ok: false as const, message: run.message ?? "The scan isn’t configured." };
  return { ok: true as const, message: `${run.newArticles} new ${run.newArticles === 1 ? "article" : "articles"} read, ${run.created.length} new ${run.created.length === 1 ? "alert" : "alerts"}, ${run.merged} updated.${run.errors.length ? ` ${run.errors.length} ${run.errors.length === 1 ? "search" : "searches"} failed.` : ""}` };
}
