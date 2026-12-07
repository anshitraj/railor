import { randomUUID } from "node:crypto";
import { z } from "zod";
import { getSession } from "../../../lib/auth";
import { isFeatureClosed } from "../../../lib/coming-soon";
import { getSundayAccess } from "../../../lib/sunday-access";
import { runAgent, type AgentEvent } from "../../../lib/agent/engine";
import type { Evidence } from "../../../lib/agent/evidence";
import { recallLearnings, recordAnswer } from "../../../lib/agent/memory-store";
import { geminiConfigured } from "../../../lib/agent/gemini";
import { createMetabolicReportEmail } from "../../../lib/emails/metabolic-report";
import { sendMail } from "../../../lib/mail";
import { consumeLimit } from "../../../lib/rate-limit";
import { appOrigin } from "../../../lib/security";
import { chargeWalletUsage } from "../../../lib/wallet";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
// Workers run in parallel; a deep answer can take a few minutes on a slow day.
export const maxDuration = 300;

const Body = z.object({
  question: z.string().trim().min(2, "Ask a question.").max(2_000, "Keep the question under 2,000 characters."),
  deep: z.boolean().optional(),
  ultron: z.boolean().optional(),
  ultronEffort: z.enum(["plus", "pro"]).optional(),
  product: z.enum(["metabolic", "sunday"]).optional(),
  history: z.array(z.object({ question: z.string().max(2_000), answer: z.string().max(4_000) })).max(6).optional(),
});

const json = (body: unknown, status: number) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "private, no-store" } });

/**
 * POST /api/agent — ask the research agent. Answers as a server-sent event
 * stream: the plan, each worker agent's tool calls and sources as they
 * happen, then the checked answer and what it cost. Signed-in workspaces
 * only: the answers carry Railor's prices.
 */
export async function POST(request: Request) {
  const session = await getSession();
  const org = session?.organization;
  if (!session || !org) return json({ error: "Sign in to ask the agent." }, 401);
  if (!geminiConfigured()) return json({ error: "The agent is not configured on this server." }, 503);

  let input: z.infer<typeof Body>;
  try {
    input = Body.parse(await request.json());
  } catch (error) {
    const message = error instanceof z.ZodError ? error.issues[0]?.message : null;
    return json({ error: message ?? "Send a question." }, 400);
  }

  const product = input.product ?? "metabolic";
  const sunday = product === "sunday" ? await getSundayAccess(session.user, org) : null;
  if (sunday && !sunday.allowed) return json({ error: "Sunday is invite only." }, 403);
  if (!sunday && isFeatureClosed("ask", session.user.isAdmin) && isFeatureClosed("agent", session.user.isAdmin)) {
    return json({ error: "This feature is not launched yet." }, 403);
  }

  // Ultron (and its emailed report) belongs to Metabolic; Sunday offers Standard and Deep.
  const ultron = product === "metabolic" && Boolean(input.ultron || input.ultronEffort);
  const ultronEffort = ultron ? (input.ultronEffort ?? "plus") : undefined;
  const deep = Boolean(input.deep || ultron);

  if (!(await consumeLimit("agent", `org:${org.id}`, ultronEffort === "pro" ? 8 : ultron ? 12 : deep ? 20 : 60, 3_600_000))) {
    return json({ error: "This workspace has asked a lot this hour. Try again in a little while." }, 429);
  }

  const requestId = randomUUID();
  const units = ultronEffort === "pro" ? 8 : ultron ? 5 : deep ? 3 : 1;
  const charge = await chargeWalletUsage(org.id, "agent_message", { idempotencyKey: requestId, userId: session.user.id, units });
  if (!charge.charged && charge.reason === "insufficient_balance") {
    return json({ error: "Your wallet balance is too low for this question. Add credit on the Wallet page." }, 402);
  }

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let open = true;
      const send = (event: AgentEvent | { type: "ready"; requestId: string }) => {
        if (!open) return;
        try { controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`)); } catch { open = false; }
      };
      // Keeps proxies from closing a quiet connection while workers search.
      const heartbeat = setInterval(() => { if (open) try { controller.enqueue(encoder.encode(": keep-alive\n\n")); } catch { open = false; } }, 15_000);
      const startedAt = Date.now();
      send({ type: "ready", requestId });
      // Facts earlier checked answers established on this topic: the agents get smarter with every answer.
      const memory = await recallLearnings(input.question);
      let gathered: Evidence[] = [];
      let costUsd: number | null = null;
      let seconds: number | null = null;
      const track = (event: AgentEvent) => {
        if (event.type === "usage") { costUsd = event.costUsd; seconds = event.seconds; }
        send(event);
      };
      try {
        // Ultron Plus & Ultron Pro stay alive on the server even if the browser tab closes so the finished report still emails cleanly.
        const answer = await runAgent({
          question: input.question,
          history: input.history ?? [],
          deep,
          ultron,
          ultronEffort,
          product,
          organizationId: org.id,
          workspace: {
            name: org.name,
            company: sunday?.company ?? null,
            entityCountry: org.entityCountry,
            targetCountries: org.targetCountries,
            settlementCurrencies: org.settlementCurrencies,
            interests: org.interests,
            building: org.building,
          },
          signal: ultron ? AbortSignal.timeout(292_000) : request.signal,
          memory,
          onEvidence: (items) => { gathered = items; },
        }, track);

        if (answer) {
          const learned = await recordAnswer({
            id: requestId,
            organizationId: org.id,
            userId: session.user.id,
            product,
            mode: ultronEffort ? `ultron_${ultronEffort}` : deep ? "deep" : "standard",
            question: input.question,
            answer,
            ledger: gathered,
            usedLearningIds: memory.map((m) => m.id),
            costUsd,
            seconds,
          });
          send({ type: "learned", count: learned });
        }

        if (ultron && ultronEffort && answer && session.user.email) {
          const seconds = Math.round((Date.now() - startedAt) / 100) / 10;
          const mail = createMetabolicReportEmail({
            to: session.user.email,
            userName: session.user.name,
            question: input.question,
            effort: ultronEffort,
            answer,
            seconds,
            appUrl: appOrigin(),
          });
          const mailResult = await sendMail(mail);
          send({ type: "emailed", to: session.user.email, sent: mailResult.sent });
        }
      } finally {
        clearInterval(heartbeat);
        if (open) { open = false; try { controller.close(); } catch { /* already closed */ } }
      }
    },
  });

  return new Response(stream, {
    headers: {
      "content-type": "text/event-stream; charset=utf-8",
      "cache-control": "private, no-store, no-transform",
      connection: "keep-alive",
      "x-accel-buffering": "no",
    },
  });
}
