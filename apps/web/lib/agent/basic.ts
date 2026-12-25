import { and, eq, inArray } from "drizzle-orm";
import { getDb, providers } from "@railor/database";
import { comparisonView, currentReference, isComparablePayout } from "../price-view";
import { deliveryDuration, providerDelivery } from "../delivery-window";
import { CURRENCY_HOME_COUNTRY } from "../price-destination";
import { comparisonGap } from "../provider-quote";
import { publicConversionRate } from "../public-conversion";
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
  const comparison = /\b(cheapest|best|compare|fastest|most|better|lowest|cheaper)\b/i.test(question)
    && /\b(providers?|apps?|payments?|transfer[s]?|banks?|send|receive|fees?|exchange rates?)\b/i.test(question);
  const conversion = /\b(convert|conversion|exchange rate|currency converter|fx rate)\b/i.test(question);
  const hasAmount = /\d/.test(question);
  const query = hasAmount || comparison ? question :
    question.replace(/\b[a-z]{3}\s*(?:to|\/|→)\s*[a-z]{3}\b/i, pair => `1 ${pair}`);
  const intent = parseFastIntent(query, workspace);
  if (intent?.kind === "fiat") {
    const { amount, from, to, country, direction, purpose, profile } = intent;
    const input = parsePriceQuery({ amount: String(amount), from, to, country, direction, purpose, profile, market: "1",
      destinationCountry: direction === "receive" ? country : intent.destinationCountry ?? CURRENCY_HOME_COUNTRY[to] });
    if (input && input.amount === amount) {
      const rateOnly = !comparison && !intent.providers.length &&
        (conversion || /\bhow much (?:is|are)\b/i.test(question) || !hasAmount) &&
        !/\b(send|transfer|receive|invoice|friend|family|supplier|after fees|paid|payout|payment|bank|markup)\b/i.test(question);
      if (rateOnly) {
        const rate = await publicConversionRate(from, to);
        const headline = `${number(amount)} ${from} → ${to}`;
        if (!rate) return result(headline, "No current reference rate is available for this pair. Try again later.");
        const asOf = rate.publishedOn ? "published " + rate.publishedOn : "checked " + rate.observedAt.slice(0, 16).replace("T", " ") + " UTC";
        const summary = `${number(amount * rate.rate)} ${to} before fees. 1 ${from} = ${number(rate.rate)} ${to}. ${rate.source}, ${asOf}.`;
        const answer = result(headline, summary);
        answer.evidence.push({ id: "E1", kind: "railor", title: rate.source, url: rate.sourceUrl,
          observedAt: rate.observedAt, snippet: summary });
        answer.followUps.push(`Compare providers to send ${amount} ${from} to ${to}`);
        return answer;
      }
      const prices = await runPriceCheck(null, input, { paidWork: false, compact: true });
      const now = Date.now();
      const reference = currentReference(prices.reference, now);
      const answer = result(`${number(amount)} ${from} → ${to}`, reference
        ? `At the reference rate of ${number(reference.rate)}, that’s ${number(amount * reference.rate)} ${to} before fees. Source · ${reference.source}, ${reference.observedAt.slice(0, 10)}.`
        : "No reference rate is available for this pair.");
      if (!hasAmount) {
        answer.summary += " Enter the full amount to compare transfer fees.";
        return answer;
      }
      const { quotes, ranked } = comparisonView(prices, now);
      const matches = (slug: string) => !intent.providers.length || intent.providers.includes(providerIdentity(slug));

      const seen = new Set<string>();
      const rows = ranked.filter(row => {
        const slug = providerIdentity(row.providerSlug);
        if (!matches(slug) || seen.has(slug)) return false;
        seen.add(slug);
        return true;
      }).slice(0, 6);
      for (const row of rows) {
        const id = `E${answer.options.length + 1}`;
        const receives = `${number(row.recipientAmount!)} ${to}`;
        answer.evidence.push({ id, kind: "railor", title: row.source.label, url: row.source.url ?? null,
          observedAt: row.observedAt || null, snippet: `${row.providerName} · ${receives}` });
        answer.options.push({ name: row.providerName, slug: row.providerSlug, receives,
          fee: row.feeAmount == null ? null : `${number(row.feeAmount)} ${row.feeCurrency ?? from}`,
          fxRate: row.rate == null ? null : number(row.rate), cost: null, speed: deliveryDuration(providerDelivery(row)),
          note: row.publicOffer ? "First-transfer offer" : row.notes[0] ?? null, evidence: [id], status: "verified" });
      }
      for (const slug of intent.providers) {
        if (rows.some(row => providerIdentity(row.providerSlug) === slug)) continue;
        const partial = quotes.find(row => providerIdentity(row.providerSlug) === slug && !isComparablePayout(row));
        const name = partial?.providerName ?? prices.unavailable?.find(row => row.providerSlug === slug)?.providerName ?? slug;
        const detail = partial?.missing?.[0] ?? "Check the fee and exchange rate for your account and payment method.";
        answer.unknowns.push(`${name} · ${detail}`);
        if (partial?.source?.url) answer.evidence.push({
          id: `E${answer.evidence.length + 1}`, kind: "railor", title: partial.source.label,
          url: partial.source.url, observedAt: partial.observedAt || null, snippet: detail,
        });
      }
      if (comparison && rows.length > 1 && !/\b(fastest|speed|lowest fee|lowest fees)\b/i.test(question)) {
        const highest = rows[0]!;
        const gaps = rows.slice(1).map(other => comparisonGap([highest, other], to));
        answer.summary += gaps.some(gap => !gap) ? " Payment methods differ. Choose the same funding and delivery methods to compare payouts."
          : gaps.some(gap => !gap?.amount || gap.winner === null) ? " Several providers have the same highest payout."
          : ` ${highest.providerName} has the highest comparable payout at ${number(highest.recipientAmount!)} ${to}. Check that the payment method works for you.`;
      }
      answer.summary += rows.length === 1 ? " Only one complete payout is available. Confirm the final terms with the provider."
        : rows.length > 1 ? " Confirm the final payout with the provider."
        : " I can’t rank these payouts without complete quotes. Try another payment method or check the provider’s calculator.";
      if (intent.providers.length && (!rows.length || answer.unknowns.length)) {
        const purposeText = profile === "personal" ? "for a personal transfer" : `as a ${profile.replace("_", " ")}`;
        answer.followUps.push(`Compare all providers to ${direction} ${amount} ${from} to ${to} ${purposeText}`);
      }
      return answer;
    }
  }
  const slugs = extractProviders(question);
  if (/\b(payment gateway|card payments?|card processing)\b/i.test(question) && !slugs.length) {
    return result("Where is your business registered?", "Include your country, the currencies your customers pay in, the settlement currency and your typical order size. In Compare providers, choose Payment gateways to check fees and payout timing.");
  }
  if (comparison || (conversion && !slugs.length)) {
    const answer = comparison
      ? result("What transfer should I compare?", "How much are you sending, in which currencies and between which countries? Include whether you’re sending personal funds, paying a supplier or receiving a client invoice. The best payout depends on those details.")
      : result("Which currencies should I convert?", "Enter the amount and both currencies. I can check the reference conversion and compare what reaches the recipient after fees when a provider publishes a complete price.");
    answer.followUps = comparison
      ? ["Compare providers to send 500 USD to PHP from the US for my family", "Compare providers to receive 1,000 USD to INR as a freelancer in India"]
      : ["Convert 500 GBP to EUR", "Convert 1,000 USD to INR"];
    return answer;
  }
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
