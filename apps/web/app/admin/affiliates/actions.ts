"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { auditLogs, getDb } from "@railor/database";
import { checkPartnerLink, setPartnerLink } from "../../../lib/affiliates";
import { requireSession } from "../../../lib/auth";
import { providerSite } from "../../../lib/provider-sites";
import { consumeLimit } from "../../../lib/rate-limit";

const PAGE = "/admin/affiliates";

async function operator() {
  const session = await requireSession();
  if (!session.user.isAdmin) throw new Error("Forbidden");
  if (!await consumeLimit("admin-affiliates", session.user.id, 120, 3_600_000)) throw new Error("Rate limited");
  return session;
}

const back = (kind: "notice" | "error", message: string): never => {
  revalidatePath(PAGE);
  redirect(`${PAGE}?${kind}=${encodeURIComponent(message)}`);
};

async function save(slug: string, link: string | null, operatorId: string) {
  await setPartnerLink(slug, link, operatorId);
  const db = await getDb();
  await db.insert(auditLogs).values({ actorId: operatorId, action: link ? "partner_link.saved" : "partner_link.removed", target: slug, metadata: link ? { link } : {} });
}

export async function savePartnerLink(form: FormData) {
  const session = await operator();
  const slug = String(form.get("providerSlug") ?? "").trim().toLowerCase();
  if (!providerSite(slug)) back("error", `Railor has no website for “${slug}”, so it has no hand-off page to earn from.`);
  const link = checkPartnerLink(String(form.get("link") ?? ""));
  if (!link) back("error", "Paste the programme’s https:// link, with no spaces. Use {url} at most once, after the site name.");
  await save(slug, link, session.user.id);
  back("notice", `Saved. “Visit” for ${slug} now uses this link.`);
}

export async function removePartnerLink(form: FormData) {
  const session = await operator();
  const slug = String(form.get("providerSlug") ?? "").trim().toLowerCase();
  await save(slug, null, session.user.id);
  back("notice", `Removed. ${slug} gets a plain link again.`);
}
