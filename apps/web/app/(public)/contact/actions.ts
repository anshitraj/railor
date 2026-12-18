"use server";

import { headers } from "next/headers";
import { z } from "zod";
import { getSession } from "../../../lib/auth";
import { DEFAULT_ADMIN_CONTACT_EMAIL } from "../../../lib/business-rules";
import { asContactTopic, contactTopicLabel } from "../../../lib/contact";
import { sendMail } from "../../../lib/mail";
import { consumeLimit, requestIdentityFromHeaders } from "../../../lib/rate-limit";
import { contactEmail } from "../../../lib/security";

export interface ContactState {
  sent: boolean;
  error?: string;
  /** The inbox to write to by hand, given only when the form could not deliver. */
  fallback?: string;
}

const Message = z.object({
  name: z.string().trim().max(80).transform((value) => value.replace(/\s+/g, " ")),
  email: z.string().trim().max(200).email(),
  message: z.string().trim().min(10).max(4000),
});

export async function sendContactMessage(_previous: ContactState, form: FormData): Promise<ContactState> {
  // A field people can't see, so only a script fills it. Answer as if it worked.
  if (form.get("website")) return { sent: true };
  const parsed = Message.safeParse({ name: form.get("name") ?? "", email: form.get("email") ?? "", message: form.get("message") ?? "" });
  if (!parsed.success) {
    return { sent: false, error: parsed.error.issues[0]?.path[0] === "email" ? "Enter an email address we can reply to." : "Write at least 10 characters." };
  }
  const { name, email, message } = parsed.data;
  const widgetInquiry = form.get("topic") === "white-label-widget";
  const topic = widgetInquiry ? "White-label widget" : contactTopicLabel(asContactTopic(form.get("topic")));
  const inbox = widgetInquiry ? DEFAULT_ADMIN_CONTACT_EMAIL : contactEmail() ?? DEFAULT_ADMIN_CONTACT_EMAIL;

  // Per visitor first, then everyone together, so the form can't use up the day's email.
  const visitor = requestIdentityFromHeaders(await headers());
  if (!(await consumeLimit("contact", visitor, 5, 3_600_000)) || !(await consumeLimit("contact-all", "all", 100, 86_400_000))) {
    return { sent: false, error: "Too many messages just now.", fallback: inbox };
  }
  // Anyone can type any address, so say which account was signed in when there was one.
  const session = await getSession().catch(() => null);
  const result = await sendMail({
    to: inbox,
    replyTo: email,
    subject: `Railor contact · ${topic} · ${name || email}`,
    text: [
      message,
      "",
      `From: ${name ? `${name} <${email}>` : email}`,
      `About: ${topic}`,
      session ? `Signed in as: ${session.user.email}${session.organization ? ` (${session.organization.name})` : ""}` : "Not signed in",
    ].join("\n"),
  });
  return result.sent ? { sent: true } : { sent: false, error: "We couldn’t send that.", fallback: inbox };
}
