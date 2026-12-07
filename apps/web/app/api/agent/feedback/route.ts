import { z } from "zod";
import { getSession } from "../../../../lib/auth";
import { recordFeedback } from "../../../../lib/agent/memory-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const Body = z.object({
  answerId: z.string().uuid(),
  vote: z.enum(["up", "down"]).nullable(),
  wrong: z.boolean().optional(),
  note: z.string().trim().max(1_000).optional(),
});

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "private, no-store" } });

/**
 * POST /api/agent/feedback: a thumbs up, a thumbs down, or "a figure is wrong"
 * on one of this workspace's answers. It moves the confidence of every fact the
 * answer used or taught, so the next answer on the topic is better.
 */
export async function POST(request: Request) {
  const session = await getSession();
  const org = session?.organization;
  if (!session || !org) return json({ error: "Sign in first." }, 401);
  let input: z.infer<typeof Body>;
  try {
    input = Body.parse(await request.json());
  } catch {
    return json({ error: "Send an answer id and a vote." }, 400);
  }
  const result = await recordFeedback({ answerId: input.answerId, organizationId: org.id, vote: input.vote, wrong: Boolean(input.wrong), note: input.note ?? null });
  if (!result.ok) return json({ error: "That answer was not found in this workspace." }, 404);
  return json({ ok: true });
}
