import { and, eq, inArray } from "drizzle-orm";
import { getDb, providers } from "@railor/database";
import { parsePriceQuery, runPriceCheck } from "../pricing";
import { extractProviders, parseFastIntent } from "./fast-path";
import type { AgentAnswer, WorkspaceProfile } from "./engine";

const number = (value: number) => value.toLocaleString("en-US", { maximumFractionDigits: 4 });
function result(headline: string, summary: string): AgentAnswer {
  return { headline, summary, summaryStatus: "uncited", recommendation: null, options: [], claims: [],
    warnings: [], unknowns: [], followUps: [], evidence: [], dropped: 0 };
}

/** Basic has no model, paid verification or fallback to metered research. */
export async function basicAnswer(question: string, workspace: WorkspaceProfile): Promise<AgentAnswer> {
  if (/\b(previous|last|earlier|prior) (answer|result|response|chat)s?\b/i.test(question)) {
    return result("Open your chat history", "Select a previous conversation to read its answers again for free.");
  }
  const query = /\d/.test(question) ? question :
    question.replace(/\b[a-z]{3}\s*(?:to|\/|→)\s*[a-z]{3}\b/i, pair => `1 ${pair}`);
  const intent = parseFastIntent(query, workspace);
  if (intent?.kind === "fiat") {
    const { amount, from, to, country, direction, purpose, profile } = intent;
    const input = parsePriceQuery({ amount: String(amount), from, to, country, direction, purpose, profile, market: "1" });
    if (input && input.amount === amount) {
      const prices = await runPriceCheck(null, input, { paidWork: false, compact: true });
      const reference = prices.reference;
      const answer = result(`${number(amount)} ${from} → ${to}`, reference
        ? `At the reference rate of ${number(reference.rate)}, that’s ${number(amount * reference.rate)} ${to} before fees. Source · ${reference.source}, ${reference.observedAt.slice(0, 10)}.`
        : "No reference rate is available for this pair.");
      const rows = prices.rows.filter(row => !row.partial && row.recipientAmount !== null &&
        (!intent.providers.length || intent.providers.includes(row.providerSlug))).slice(0, 6);
      for (const row of rows) {
        const id = `E${answer.options.length + 1}`;
        const receives = `${number(row.recipientAmount!)} ${to}`;
        answer.evidence.push({ id, kind: "railor", title: row.source.label, url: row.source.url ?? null,
          observedAt: row.observedAt || null, snippet: `${row.providerName} · ${receives}` });
        answer.options.push({ name: row.providerName, slug: row.providerSlug, receives,
          fee: row.feeAmount == null ? null : `${number(row.feeAmount)} ${row.feeCurrency ?? from}`,
          fxRate: row.rate == null ? null : number(row.rate), cost: null, speed: row.delivery,
          note: row.publicOffer ? "First-transfer offer" : row.notes[0] ?? null, evidence: [id], status: "verified" });
      }
      answer.summary += rows.length ? " Confirm the final payout with the provider." : " No complete provider quotes matched.";
      return answer;
    }
  }
  const slugs = extractProviders(question);
  if (slugs.length && !/\d/.test(question)) {
    const db = await getDb();
    const rows = await db.select({ name: providers.name, description: providers.description, url: providers.websiteUrl })
      .from(providers).where(and(eq(providers.isDemo, false), inArray(providers.slug, slugs))).limit(5);
    if (rows.length) {
      const answer = result("Provider directory", rows.map(p => `${p.name} — ${p.description}`).join("\n\n"));
      answer.evidence = rows.map((p, i) => ({ id: `E${i + 1}`, title: p.name, url: p.url, kind: "railor", observedAt: null, snippet: p.description }));
      return answer;
    }
  }
  return result("Try a basic comparison", "Include an amount and currency pair, such as 1,000 USD to INR, or ask about a provider. Choose a research mode for more complex questions. No credits were used.");
}
