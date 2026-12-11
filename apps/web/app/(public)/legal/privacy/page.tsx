import Link from "next/link";
import { SectionLabel } from "@railor/ui";
import { pageMetadata } from "../../../../lib/seo";

export const metadata = pageMetadata({
  title: "Privacy Policy",
  description: "What Railor collects, how credentials are encrypted, zero-cookie analytics and your privacy controls.",
  path: "/legal/privacy",
});

const COLLECTED: Array<[string, string]> = [
  ["Account", "Your email address and, if you sign in with Google or GitHub, the display name they return. No passwords — sign-in is by magic link or OAuth."],
  ["Workspace", "What you create: corridors, monitors, alerts, policies, decisions, readiness answers, invitations and provider-connection metadata. Provider credentials, if you add any, are encrypted at rest (AES-256-GCM)."],
  ["Messages and payments", "A message from the contact page is emailed to us with the address you give and is not saved in Railor’s database. Dodo Payments takes card and UPI payments; Railor never sees your card number."],
  ["API usage", "Per-key request counts, endpoints, status codes and latency — used for quotas, the usage dashboard and abuse prevention."],
  ["Security", "Rate-limit counters keyed by a one-way hash of your IP or email. Raw IP addresses are not stored."],
  ["Cookies", "Two strictly necessary cookies: a session cookie and the id of the workspace you last opened. No advertising or cross-site tracking cookies. Analytics and error monitoring (below) set no cookies and store nothing in your browser."],
  ["Analytics", "Railor counts visits on its own servers: the page opened, the site that linked to it, whether it was a phone or a computer, and whether you were signed in. Instead of a cookie it uses a one-way code made from your IP address and browser that changes every day, so a visitor can be counted for that day and not followed to the next. Neither the IP address nor the browser string is saved, query strings are never recorded, Do Not Track and Global Privacy Control are honoured, and records are deleted after 180 days."],
  // Said only when the optional analytics service is actually switched on.
  ...(process.env.NEXT_PUBLIC_POSTHOG_KEY ? [["Product events", "Page views and a few product events (for example, that a provider link was opened or an alert was created) are also counted with PostHog, in a mode that writes no cookies and no browser storage, records no sessions and honours Do Not Track. Events carry the page path, the provider and the currency pair, never amounts, names or email addresses."] as [string, string]] : []),
  ["Error monitoring", "When Railor crashes, the error message and the page path are sent to Sentry so we can fix it. Cookies, request headers and request bodies are removed first. Reports travel through Railor's own servers."],
];

export default function PrivacyPage() {
  return (
    <article className="flex max-w-3xl flex-col gap-8">
      <div className="flex flex-col gap-3">
        <SectionLabel>Legal</SectionLabel>
        <h1 className="text-[26px] font-semibold leading-tight tracking-tight sm:text-[34px]">Privacy Policy</h1>
        <p className="text-[14px] leading-relaxed text-[var(--color-muted)]">
          What this Railor deployment stores, why, and what you can do about it. Written to match what the code actually does.
        </p>
      </div>

      <section className="flex flex-col gap-3">
        <h2 className="text-[18px] font-semibold">What is collected</h2>
        <dl className="flex flex-col divide-y divide-[var(--color-line)] overflow-hidden rounded-[var(--radius-card)] border border-[var(--color-line)] bg-[var(--color-surface)]">
          {COLLECTED.map(([term, detail]) => (
            <div key={term} className="grid gap-1 px-5 py-4 sm:grid-cols-[140px_1fr]">
              <dt className="text-[14px] font-semibold">{term}</dt>
              <dd className="text-[13.5px] leading-relaxed text-[var(--color-muted)]">{detail}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="flex flex-col gap-2.5">
        <h2 className="text-[18px] font-semibold">How it is used</h2>
        <p className="text-[14.5px] leading-relaxed text-[var(--color-muted)]">
          To run the product for your organization: sign you in, show your workspace, deliver alerts you asked for, meter the API, and keep the service secure. Your workspace data is never sold.
        </p>
        <p className="text-[14.5px] leading-relaxed text-[var(--color-muted)]">
          When the operator enables them, the text of a search may be sent to a language-model provider to interpret it, and a corridor query to a web-research provider for fresh market discovery. Only the query itself is sent — never your workspace records, readiness profile or keys.
        </p>
        <p className="text-[14.5px] leading-relaxed text-[var(--color-muted)]">
          Email is sent only for sign-in links, invitations, alerts you configured and messages you send us, through the SMTP provider the operator sets up.
        </p>
      </section>

      <section className="flex flex-col gap-2.5">
        <h2 className="text-[18px] font-semibold">Your choices</h2>
        <ul className="flex flex-col gap-1.5 text-[14.5px] leading-relaxed text-[var(--color-muted)]">
          <li>• Leave a workspace or remove members from Settings → Team.</li>
          <li>• Revoke API keys and provider connections at any time from the dashboard.</li>
          <li>• Ask the deployment operator to export or delete your account data.</li>
        </ul>
      </section>

      <p className="text-[13px] text-[var(--color-muted)]">
        See also the <Link href="/legal/terms" className="font-semibold text-[var(--color-orange-deep)] underline underline-offset-2">Terms of Service</Link>.
      </p>
    </article>
  );
}
