import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { ensureMigrated, getDb, users } from "@railor/database";
import { createMagicLink } from "../../../../lib/auth";
import { isAdminHost } from "../../../../lib/admin-host";
import { sendMail, smtpConfigured } from "../../../../lib/mail";
import { isOperatorAccount } from "../../../../lib/operators";
import { consumeLimit, requestIdentity } from "../../../../lib/rate-limit";
import { createSignInEmail } from "../../../../lib/emails/sign-in";
import { requestOrigin } from "../../../../lib/security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const Body = z.object({
  email: z.string().trim().toLowerCase().email(),
  returnTo: z.string().max(500).optional(),
  adminOnly: z.boolean().optional(),
});

/**
 * Issues a magic link. With AUTH_EMAIL_TRANSPORT=console (the development
 * default) the link is returned in the response and logged, so a fresh clone
 * can sign in without an SMTP account. It is clearly labelled as such.
 */
export async function POST(request: Request) {
  const transport = process.env.AUTH_EMAIL_TRANSPORT ?? "console";
  if (!["console", "smtp"].includes(transport) ||
      (process.env.NODE_ENV === "production" && transport === "console") ||
      (transport === "smtp" && !smtpConfigured())) {
    return NextResponse.json({ error: "email_unavailable" }, { status: 503 });
  }
  try {
    return await issueLink(request, transport);
  } catch (error) {
    console.error(JSON.stringify({ event: "sign_in_failed", errorType: error instanceof Error ? error.name : "UnknownError" }));
    return NextResponse.json({ error: "sign_in_unavailable" }, { status: 503 });
  }
}

async function issueLink(request: Request, transport: string) {
  if (!await consumeLimit("magic-ip", requestIdentity(request), 10, 900_000)) {
    return NextResponse.json({ error: "rate_limited" }, { status: 429 });
  }
  const parsed = Body.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid_email" }, { status: 400 });
  }

  const email = parsed.data.email.trim().toLowerCase();
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  const onAdminHost = isAdminHost(host);

  if (parsed.data.adminOnly || onAdminHost) {
    let allowed = isOperatorAccount({ email, isAdmin: false });
    if (!allowed && !process.env.DATABASE_URL?.trim() && !process.env.VERCEL && !process.env.K_SERVICE) {
      await ensureMigrated();
      const db = await getDb();
      const [existing] = await db.select({ email: users.email, isAdmin: users.isAdmin }).from(users).where(eq(users.email, email)).limit(1);
      if (existing && isOperatorAccount(existing)) allowed = true;
    }
    if (!allowed) {
      return NextResponse.json({ error: "admin_only" }, { status: 403 });
    }
  }

  if (!await consumeLimit("magic-email", email, 3, 900_000)) {
    return NextResponse.json({ sent: true });
  }
  const returnTo = parsed.data.returnTo ?? (onAdminHost ? "/admin" : undefined);
  const { url } = onAdminHost
    ? await createMagicLink(email, returnTo, requestOrigin(request))
    : await createMagicLink(email, returnTo);

  if (transport === "console") {
    console.log(`\n▸ Railor sign-in link for ${parsed.data.email}:\n  ${url}\n`);
    return NextResponse.json({ sent: true, devLink: url, transport });
  }

  const result = await sendMail(createSignInEmail(parsed.data.email, url));

  if (!result.sent) {
    return NextResponse.json({ sent: false, error: "email_unavailable" }, { status: 503 });
  }
  return NextResponse.json({ sent: true, transport });
}
