"use server";

import { headers } from "next/headers";
import { z } from "zod";
import { DEFAULT_ADMIN_CONTACT_EMAIL } from "../../../lib/business-rules";
import { sendMail } from "../../../lib/mail";
import { discrepancyReasons, type DiscrepancyQuote } from "../../../lib/price-discrepancy";
import { consumeLimit, requestIdentityFromHeaders } from "../../../lib/rate-limit";
import { contactEmail } from "../../../lib/security";

const currency = z.string().regex(/^[A-Z]{3,5}$/);
const label = z.string().trim().max(300).transform(value => value.replace(/\s+/g, " "));
const timestamp = z.string().max(48).regex(/^\d{4}-\d{2}-\d{2}[^\r\n]*$/).refine(value => Number.isFinite(Date.parse(value)));
const quoteSchema = z.object({
  from: currency,
  to: currency,
  amount: z.number().positive(),
  profile: z.enum(["personal", "business", "freelancer", "sole_proprietor"]).optional(),
  generatedAt: timestamp.optional(),
  direction: z.enum(["send", "receive"]).optional(),
  paymentMethod: z.enum(["local_bank", "wire", "card", "transfer_service"]).optional(),
  provider: label.pipe(z.string().min(1)),
  slug: z.string().regex(/^[\w.:-]{1,120}$/),
  product: label.optional(),
  basis: z.enum(["exact", "live_public", "published", "market_estimate"]),
  source: label,
  observedAt: timestamp.nullable(),
  rateObservedAt: timestamp.nullable(),
  payout: z.number().nullable(),
  rate: z.number().nullable(),
  fee: z.number().nullable(),
  feeCurrency: currency.nullable(),
  delivery: label.nullable(),
  firstTransfer: z.boolean(),
  partial: z.boolean(),
}).refine(quote => quote.from !== quote.to);

export type ReportResult = { sent: true } | { sent: false; error: string; fallback?: string };

export async function reportDiscrepancy(quote: DiscrepancyQuote, reason: string, correction: string): Promise<ReportResult> {
  const parsed = quoteSchema.safeParse(quote);
  if (!parsed.success) return { sent: false, error: "Refresh the comparison and try again." };
  const issue = z.enum(discrepancyReasons).safeParse(reason);
  const details = z.string().trim().min(1).max(500).safeParse(correction);
  if (!issue.success || !details.success) return { sent: false, error: "Choose a reason and describe what you saw in 500 characters or fewer." };

  const q = parsed.data;
  const inbox = contactEmail() ?? DEFAULT_ADMIN_CONTACT_EMAIL;
  const visitor = requestIdentityFromHeaders(await headers());
  if (!(await consumeLimit("discrepancy", visitor, 5, 3_600_000)) || !(await consumeLimit("contact-all", "all", 100, 86_400_000))) {
    return { sent: false, error: "Too many reports right now. Please try again later.", fallback: inbox };
  }

  const result = await sendMail({
    to: inbox,
    subject: `Railor price discrepancy · ${q.slug} · ${q.from} → ${q.to} · ${issue.data}`,
    text: [
      `Reported: ${new Date().toISOString()}`,
      `Quote generated: ${q.generatedAt ?? "unknown"} · Profile: ${q.profile ?? "unspecified"}`,
      `Provider: ${q.provider} (${q.slug})${q.product ? " · " + q.product : ""}`,
      `Transfer: ${q.amount} ${q.from} → ${q.payout ?? "unknown"} ${q.to}`,
      `Direction: ${q.direction ?? "unspecified"} · Payment method: ${q.paymentMethod ?? "unspecified"}`,
      `Rate: ${q.rate ?? "unknown"} · Fee: ${q.fee == null ? "unknown" : [q.fee, q.feeCurrency].filter(value => value != null).join(" ")}`,
      `Delivery: ${q.delivery ?? "unknown"} · First transfer offer: ${q.firstTransfer} · Partial: ${q.partial}`,
      `Source: ${q.source} (${q.basis}) · Observed: ${q.observedAt ?? "unknown"}`,
      ...(q.rateObservedAt ? [`Exchange rate observed: ${q.rateObservedAt}`] : []),
      "",
      `Issue: ${issue.data}`,
      "User correction (unverified):",
      details.data,
    ].join("\n"),
  });
  return result.sent ? { sent: true } : { sent: false, error: "We couldn’t send your report. Please try again.", fallback: inbox };
}
