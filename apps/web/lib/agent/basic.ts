import { and, eq, inArray } from "drizzle-orm";
import { getDb, providers } from "@railor/database";
import { comparisonView, isComparablePayout } from "../price-view";
import { providerIdentity } from "../price-display";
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
      const { quotes } = comparisonView(prices, Date.now());
      const matches = (slug: string) => !intent.providers.length || intent.providers.includes(providerIdentity(slug));

      const rows = quotes.filter(row => matches(row.providerSlug) && isComparablePayout(row))
        .sort((a, b) => b.recipientAmount! - a.recipientAmount!).slice(0, 6);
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
      for (const slug of intent.providers) {
        if (rows.some(row => providerIdentity(row.providerSlug) === slug)) continue;
        const partial = prices.rows.find(row => providerIdentity(row.providerSlug) === slug && row.partial &&
          row.basis === "published" && row.profileAssessment?.status !== "not_supported");
        const name = partial?.providerName ?? prices.unavailable?.find(row => row.providerSlug === slug)?.providerName ?? slug;
        const detail = partial?.missing?.[0] ?? "Check the fee and exchange rate for your account and payment method.";
        answer.unknowns.push(`${name} · ${detail}`);
        if (partial?.source?.url) answer.evidence.push({
          id: `E${answer.evidence.length + 1}`, kind: "railor", title: partial.source.label,
          url: partial.source.url, observedAt: partial.observedAt || null, snippet: detail,
        });
      }
      answer.summary += rows.length ? " Confirm the final payout with the provider."
        : " I can’t rank these payouts without complete quotes. Try another payment method or check the provider’s calculator.";
      if (intent.providers.length && (!rows.length || answer.unknowns.length)) {
        const purposeText = profile === "personal" ? "for a personal transfer" : `as a ${profile.replace("_", " ")}`;
        answer.followUps.push(`Compare all providers to ${direction} ${amount} ${from} to ${to} ${purposeText}`);
      }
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
