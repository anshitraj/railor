"use server";

import { and, eq, sql } from "drizzle-orm";
import { getDb, savedSearches, organizations } from "@railor/database";
import { z } from "zod";
import { requireSession } from "../../../../lib/auth";
import { getEntitlement } from "../../../../lib/entitlements";
import { apiTierFor } from "../../../../lib/plans";
import { designs, widgetConfig, widgetSummary } from "../../../../lib/comparison-widget";
import { sendContactMessage, type ContactState } from "../../../(public)/contact/actions";
import { isWidget } from "../../../../lib/published-widgets";

const inquiryFields = z.object({
  company: z.string().trim().min(1).max(160),
  domain: z.string().trim().max(250),
  comments: z.string().trim().max(3000),
});

export async function requestWhiteLabel(input: unknown, form: FormData): Promise<ContactState> {
  await requireSession();
  const fields = inquiryFields.safeParse(Object.fromEntries(form));
  const widget = widgetConfig.safeParse(input);
  if (!fields.success || !widget.success) {
    return { sent: false, error: "Check your company name, widget settings and comments." };
  }
  const { company, domain, comments } = fields.data;
  const { layout, theme } = widget.data;
  form.set("topic", "white-label-widget");
  form.set("message", [
    "I'd like a white-label Railor comparison widget for my app.",
    "",
    "Company · " + company,
    domain && "App or website · " + domain,
    "Design · " + designs[layout].name + " · " + theme + " theme",
    "Settings · " + widgetSummary(widget.data),
    comments && "\nComments\n" + comments,
  ].filter(Boolean).join("\n"));
  return sendContactMessage({ sent: false }, form);
}

export async function publishWidget(input: unknown) {
  const session = await requireSession();
  const org = session.organization?.id;
  const config = widgetConfig.safeParse(input).data;
  if (!org || !config || (session.role !== "admin" && session.role !== "owner")) return { error: "Check your settings and workspace role." };
  const plan = (await getEntitlement(org)).plan;
  if (apiTierFor(plan) === "free") return { error: "Publishing requires Business." };
  return (await getDb()).transaction(async tx => {
    await tx.select({ id: organizations.id }).from(organizations).where(eq(organizations.id,org)).for("update");
    const [total] = await tx.select({ n: sql<number>`count(*)::int` }).from(savedSearches).where(and(isWidget, eq(savedSearches.organizationId, org)));
    if (total && total.n >= (plan === "business" ? 1 : 25)) return { error: "Remove a widget before publishing another. This workspace has 25." };
    const [row] = await tx.insert(savedSearches).values({ organizationId: org, createdBy: session.user.id,
      input: "Comparison widget", query: { kind: "comparison_widget", ...config } }).returning({ id: savedSearches.id });
    return { widget: { id: row!.id, config } };
  });
}

export async function unpublishWidget(id: string) {
  const session = await requireSession();
  if (!session.organization || (session.role !== "admin" && session.role !== "owner") || !z.string().uuid().safeParse(id).success) return false;
  const rows = await (await getDb()).delete(savedSearches).where(and(isWidget, eq(savedSearches.id,id),
    eq(savedSearches.organizationId,session.organization.id))).returning({ id: savedSearches.id });
  return rows.length === 1;
}
