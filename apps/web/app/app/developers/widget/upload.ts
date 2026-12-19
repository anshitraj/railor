"use server";

import { createHash } from "node:crypto";
import sharp from "sharp";
import { and, desc, eq, gt, sql } from "drizzle-orm";
import { getDb, organizations, savedSearches } from "@railor/database";
import { requireSession } from "../../../../lib/auth";
import { DEFAULT_ADMIN_CONTACT_EMAIL } from "../../../../lib/business-rules";
import { designs, widgetConfig, widgetSummary } from "../../../../lib/comparison-widget";
import { sendMail } from "../../../../lib/mail";
import { consumeLimit } from "../../../../lib/rate-limit";

async function decodeLogo(data: string) {
  const bytes = Buffer.from(data.slice(data.indexOf(",") + 1), "base64");
  const image = sharp(bytes, { limitInputPixels: 420 * 96 });
  const { format, width, height, pages } = await image.metadata();
  if (!["png", "webp"].includes(format) || width > 420 || height > 96 || (pages ?? 1) > 1) return null;
  // Re-encode the pixels so the email and operator preview never contain the original file or metadata.
  return image.png().toBuffer();
}

export async function uploadWidgetLogo(input: unknown) {
  const { user, organization } = await requireSession();
  const config = widgetConfig.safeParse(input).data;
  if (!organization || !config?.brand?.logo) return { error: "Check your logo, brand details and transfer settings." };
  if (!await consumeLimit("widget-logo", user.id, 5, 3600000) ||
      !await consumeLimit("widget-logos-all", "all", 100, 86400000)) {
    return { error: "Too many uploads. Please try again later." };
  }
  const logo = await decodeLogo(config.brand.logo).catch(() => null);
  if (!logo) return { error: "Couldn’t read that logo. Choose another image." };
  const { brand, layout, theme } = config;
  const { name, link, label, accent } = brand;
  const details = {
    name, link, label, accent, design: designs[layout].name, theme, settings: widgetSummary(config),
    contact: user.name, email: user.email, company: organization.name, domain: organization.companyDomain,
  };
  const fingerprint = createHash("sha256").update(JSON.stringify(details)).update(logo).digest("hex");
  const query = { kind: "white_label_request", ...details, fingerprint, logo: logo.toString("base64") };
  const db = await getDb();
  // A private request has a separate kind from a publishable embed. Serialize simultaneous retries.
  const request = await db.transaction(async tx => {
    await tx.select({ id: organizations.id }).from(organizations).where(eq(organizations.id, organization.id)).for("update");
    const [previous] = await tx.select().from(savedSearches).where(and(
      eq(savedSearches.organizationId, organization.id), eq(savedSearches.createdBy, user.id),
      sql`${savedSearches.query}->>'kind' = 'white_label_request'`,
      sql`${savedSearches.query}->>'fingerprint' = ${fingerprint}`,
      gt(savedSearches.createdAt, new Date(Date.now() - 86400000)),
    )).orderBy(desc(savedSearches.createdAt)).limit(1);
    if (previous) {
      if (previous.query.delivery === "sent") return null;
      if (previous.query.delivery === "pending" && Number(previous.query.attempt) > Date.now() - 120000) return null;
    }
    const pending = { ...query, delivery: "pending", attempt: Date.now() };
    if (previous) {
      await tx.update(savedSearches).set({ query: pending }).where(eq(savedSearches.id, previous.id));
      return previous.id;
    }
    const [created] = await tx.insert(savedSearches).values({
      organizationId: organization.id, createdBy: user.id, input: "White-label widget request", query: pending,
    }).returning({ id: savedSearches.id });
    return created!.id;
  });
  if (!request) return { received: true };
  const result = await sendMail({
    to: DEFAULT_ADMIN_CONTACT_EMAIL, replyTo: user.email, subject: "Railor · White-label widget request",
    text: [
      "A customer shared their widget setup for follow-up. Reply to contact them.",
      "", "Contact · " + (user.name || user.email), "Email · " + user.email,
      "Workspace · " + organization.name, "Company domain · " + (organization.companyDomain || "Not supplied"),
      "", "Brand · " + name, "Button · " + label, "Destination · " + link, "Button color · " + accent,
      "Preview · " + details.design + " · " + theme, "Settings · " + details.settings, "Request · " + request,
    ].join("\n"),
    attachments: [{ filename: "company-logo.png", content: logo, contentType: "image/png", contentDisposition: "attachment" }],
  });
  await db.update(savedSearches).set({ query: { ...query, delivery: result.sent ? "sent" : "failed" } })
    .where(eq(savedSearches.id, request));
  return result.sent ? { received: true } : { error: "Your request is saved. The email notification failed." };
}
