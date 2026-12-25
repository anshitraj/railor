import { Screen } from "../../../../components/docs/screens";
import { Bullet, Bullets } from "../../../../components/docs/bullets";
import { DocsHeader } from "../../../../components/docs/docs-header";
import { InlineCode } from "../../../../components/docs/inline-code";
import { pageMetadata } from "../../../../lib/seo";

export const metadata = pageMetadata({
  markdown: true,
  title: "Platform Changelog",
  description: "Product, pricing adapter, API, CLI and global corridor updates shipped in Railor.",
  path: "/docs/changelog",
});

const ENTRIES: Array<{ version: string; date: string; items: string[] }> = [
  {
    version: "0.7.0",
    date: "25 Dec 2026",
    items: [
      "Anyone can request the last 7 days of recorded payouts with the standard MCP tool `get_price_history`. For 30 or 90 days, connect a Business or Enterprise workspace.",
      "Partner reports include signed-out visitors who follow provider links and identify links from Railor’s MCP answers. Clicks do not affect provider rankings.",
    ],
  },
  {
    version: "0.6.0",
    date: "25 Dec 2026",
    items: [
      "`convert_currency` shows the value before fees with the source and observation time. Ten example questions are available through MCP prompts.",
      "`compare_providers` includes published delivery times and limits for the currency pair when available. The provider details identify which terms still need confirmation.",
      "Provider prices show delivery durations. Each published fee estimate includes the date of the fee schedule and a separate source for the exchange rate.",
    ],
  },
  {
    version: "0.5.0",
    date: "25 Dec 2026",
    items: [
      "`get_price_history` draws a chart of recorded payouts in assistants that support MCP Apps. Other clients get the same text answer as before.",
      "The compact view of `compare_prices` adds `published_prices`, totals worked out from a provider's published fees. They stay separate from live quotes.",
      "`compare_prices` and `check_provider_price` add a `provider_url` that opens the provider through Railor. Railor may earn a commission if someone signs up. Prices and their order never depend on it.",
      "`get_provider_changes` and `GET /v1/changes` leave out detections that nobody has reviewed yet.",
      "A provider whose products Railor has not mapped is now reported as unknown, not unavailable. Tools name the argument to correct when an input is wrong.",
    ],
  },
  {
    version: "0.4.0",
    date: "18 Dec 2026",
    items: [
      "Business and Enterprise workspaces can use `get_price_history` over MCP to compare recorded provider payouts over 7, 30 or 90 days.",
      "Added installation guides for Cursor, Google Gemini and Gemini CLI, a Cursor plugin and a Gemini CLI extension.",
    ],
  },
  {
    version: "0.3.0",
    date: "17 Aug 2026",
    items: [
      "CLI: `pnpm cli <command>` — corridors search, providers list, changes list, watch (list/add/remove/alerts), eligibility. Every command is a thin client over `/v1`; `--json` on any read prints the raw response.",
      "GET /v1/changes?since=7d|24h|30m|<ISO date> — filter the change feed by recency, not just by count.",
    ],
  },
  {
    version: "0.2.0",
    date: "17 Aug 2026",
    items: [
      "POST /v1/eligibility — per-provider readiness diffed against your organization's KYB profile, with what-if overrides.",
      "Watchlists over REST: list, create, inspect, retune and disarm monitors on providers, corridors, countries, assets and products.",
      "Alert fan-out: approving a change now alerts every matching watch, and a newly armed watch immediately reports the published changes that already affect it.",
    ],
  },
  {
    version: "0.1.0",
    date: "17 Aug 2026",
    items: [
      "Capability graph, eligibility engine and evidence model.",
      "Public search with value before authentication.",
      "Three-question onboarding that materializes corridors, a monitor and a filtered change feed.",
      "Corridor Explorer with ranking presets and in-place explanations.",
      "Provider directory, profiles, comparison and shareable read-only comparisons.",
      "Monitoring, change feed and KYB readiness profile.",
      "REST /v1 endpoints, developer portal with test keys, and a read-only MCP server.",
    ],
  },
];

export default function ChangelogPage() {
  return (
    <>
      <DocsHeader eyebrow="Resources" title="Changelog">Follow changes to the workspace and the developer tools.</DocsHeader>
      <section className="manual-step">
        <h2 id="history">Activity moved to History</h2>
        <time dateTime="2026-12-18">18 December 2026</time>
        <p>Railor opens on <a href="/docs/compare">Convert currencies</a>. Expand <a href="/docs/history#activity">Activity and payments</a> in History for your weekly chart, activity breakdown and recent payments.</p>
        <Screen name="activity" />
      </section>

      {ENTRIES.map((entry) => (
        <section key={entry.version} className="manual-step border-t border-[var(--color-line)] pt-7">
          <div className="flex items-center gap-3">
            <h2 id={`v${entry.version.replaceAll(".", "-")}`} className="text-[24px] font-semibold">
              {entry.version}
            </h2>

            <span aria-hidden className="h-px flex-1 bg-[var(--color-line)]" />
            <span className="font-mono text-[12px] text-[var(--color-muted)]">{entry.date}</span>
          </div>
          <Bullets className="text-[var(--color-ink-soft)]">
            {entry.items.map((item) => (
              <Bullet key={item}>
                <InlineCode>{item}</InlineCode>
              </Bullet>
            ))}
          </Bullets>
        </section>
      ))}
    </>
  );
}
