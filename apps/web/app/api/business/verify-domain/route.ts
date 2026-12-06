import { z } from "zod";
import { getSession } from "../../../../lib/auth";
import { consumeLimit } from "../../../../lib/rate-limit";
import { validateWorkEmail } from "../../../../lib/business-rules";
import { verifyDomainExists } from "../../../../lib/business-verification";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const Body = z.object({
  domain: z.string().trim().min(3, "Enter a company domain.").max(253),
  email: z.string().trim().max(254).optional(),
});

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", "cache-control": "private, no-store" },
  });

/**
 * POST /api/business/verify-domain — live DNS check for company domains during
 * business onboarding and Personal → Business upgrade applications.
 */
export async function POST(request: Request) {
  const session = await getSession();
  if (!session) return json({ ok: false, reason: "Sign in to verify a domain." }, 401);

  if (!(await consumeLimit("verify_domain", `user:${session.user.id}`, 30, 3_600_000))) {
    return json({ ok: false, reason: "Too many domain checks. Wait a few minutes and try again." }, 429);
  }

  let input: z.infer<typeof Body>;
  try {
    input = Body.parse(await request.json());
  } catch (error) {
    const message = error instanceof z.ZodError ? error.issues[0]?.message : null;
    return json({ ok: false, reason: message ?? "Enter a company domain." }, 400);
  }

  if (input.email) {
    const emailCheck = validateWorkEmail(input.email, input.domain);
    if (!emailCheck.ok) {
      return json({ ok: false, domain: input.domain, hasMx: false, reason: emailCheck.reason }, 200);
    }
  }

  const check = await verifyDomainExists(input.domain);
  return json(check, 200);
}
