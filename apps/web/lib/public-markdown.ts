import { agentGuidanceLines, developerResourceLines, priceLookupLines } from "./agent-discovery";
import { buildCountrySeoPage, COUNTRY_SEO_PAGES, countrySeoPath } from "./country-seo";
import { coverageCountLines } from "./coverage-count-notes";
import { docsGuides } from "./docs-guides";
import { GUIDES, guideHref } from "./guides/catalog";
import { GUIDE_CONTENT, type Block } from "./guides/content";
import { PRICING_ANSWERS, PRICING_SUMMARY } from "./pricing-answers";
import { PLAN_LIMITS, PLAN_PRICES, PAID_PLANS } from "./plans";
import { absoluteUrl, markdownPath, SITE_DESCRIPTION, siteOrigin } from "./seo";
import { SEO_PAGES, type SeoPage } from "./seo-pages";
import type { Faq } from "./seo-schema";

// Render only public editorial data. Never fetch a path, forward cookies or serialize
// a signed-in user's HTML (the developer docs can contain a workspace's test key).
type Document = { path: string; title: string; render: () => string[] };

function link(label: string, href: string) {
  // Keep the amount, route and section in public tool links. Canonicals omit these.
  return `[${label}](${new URL(href, siteOrigin()).href})`;
}

function faq(items: readonly Faq[]) {
  return items.length ? ["## Frequently asked questions", ...items.flatMap(item => [
    `### ${item.q}`, item.a, ...(item.action ? [link(item.action.label, item.action.href)] : []),
  ])] : [];
}

function blockText(block: Block): string {
  switch (block.type) {
    case "p": return block.text;
    case "callout": return `**${block.title}**\n\n${block.text}`;
    case "list": return block.items.map((item, i) => `${block.ordered ? (i + 1) + "." : "-"} ${item}`).join("\n");
    case "steps": return [
      block.title && `**${block.title}**`,
      ...block.items.map((item, i) => `${i + 1}. **${item.title}** ${item.text}${item.action ? " " + link(item.action.label, item.action.href) : ""}`),
    ].filter(Boolean).join("\n");
    case "figure": return `${link(block.title, block.src)} — ${block.caption}`;
    case "video": return [link(block.title, block.src), block.caption, block.cta && link(block.cta.label, block.cta.href)].filter(Boolean).join(" ");
    case "table": {
      const row = (cells: string[]) => "| " + cells.map(cell => cell.replaceAll("|", "\\|").replaceAll("\n", " ")).join(" | ") + " |";
      return [block.caption && block.caption + "\n", row(block.head), row(block.head.map(() => "---")), ...block.rows.map(row)].filter(Boolean).join("\n");
    }
  }
}

function comparison(page: SeoPage): string[] {
  return [
    "Reviewed " + page.updated, ...page.intro, link(page.cta.label, page.cta.href),
    ...page.sections.flatMap(section => [
      "## " + section.heading, ...(section.paragraphs ?? []),
      ...(section.items ? [section.items.map(item => "- " + item).join("\n")] : []),
      ...(section.code ? ["~~~\n" + section.code + "\n~~~"] : []),
    ]),
    ...faq(page.faq), "## Related resources", page.related.map(item => "- " + link(item.label, item.href)).join("\n"),
    "Check the source and observation time on the live page. Confirm the final price with the provider before sending.",
  ];
}

const guides: Document[] = GUIDES.map(guide => ({
  path: guideHref(guide.slug), title: guide.title,
  render() {
    const body = GUIDE_CONTENT[guide.slug]!;
    const { from, to, country } = guide.route;
    return [
      "Reviewed " + guide.updated, body.intro,
      link("Compare current prices", `/prices?from=${from}&to=${to}&destinationCountry=${country}`),
      ...(body.takeaways?.length ? ["## Key takeaways", body.takeaways.map(item => "- " + item).join("\n")] : []),
      ...body.sections.flatMap(section => ["## " + section.heading, section.lead ?? "", ...section.blocks.map(blockText)]),
      ...faq(body.faq),
      ...(body.sources?.length ? ["## Sources", body.sources.map(src => "- " + link(src.label, src.url)).join("\n")] : []),
    ];
  },
}));

const comparisons = SEO_PAGES.map(page => ({ path: page.path, title: page.h1, render: () => comparison(page) }));
const countries = COUNTRY_SEO_PAGES.map(country => ({
  path: countrySeoPath(country.slug), title: `Send money to ${country.name} (${country.from} → ${country.currency})`,
  render: () => comparison(buildCountrySeoPage(country)),
}));

function list(documents: readonly Document[]) {
  return documents.map(item => "- " + link(item.title, markdownPath(item.path))).join("\n");
}

const reference: Document[] = [
  ...docsGuides.map(({ path, title, steps }) => ({
    path, title, render: () => steps.map((step, i) => `${i + 1}. ${step}`),
  })),
  { path: "/", title: "Railor", render: () => [
    SITE_DESCRIPTION, "Railor compares routes. The chosen provider handles the transfer.", PRICING_SUMMARY,
    link("Compare a transfer", "/prices"), link("Pricing and plans", "/pricing"), link("Developer documentation", "/docs"),
    coverageCountLines().join("\n"),
  ] },
  { path: "/pricing", title: "Railor pricing and plans", render: () => [
    PRICING_SUMMARY,
    ...PAID_PLANS.map(id => {
      const tier = PLAN_PRICES[id], limits = PLAN_LIMITS[id];
      return `## ${tier.name}\n\n$${tier.monthlyUsd} USD per month. ${limits.rateAlerts} rate alerts, ${limits.savedPairs} saved pairs and ${limits.monitors} monitors.`;
    }),
    ...faq(PRICING_ANSWERS), link("API limits", "/docs/api"), link("Railor Pay fees", "https://pay.railor.xyz/pricing"),
  ] },
  { path: "/prices", title: "Compare international transfer prices", render: () => [
    "Set the total amount to spend, source currency, destination currency and payout method. Compare final credits for eligible routes. This document contains no live prices.",
    priceLookupLines().join("\n"),
    "## More comparisons",
    link("Compare USD 1,000 to INR", "/prices?from=USD&to=INR&amount=1000&destinationCountry=IN"),
    link("Compare stablecoin cash-out", "/prices?mode=stablecoin"), link("Price sources", "/docs/pricing"), list(comparisons),
  ] },
  { path: "/business", title: "Railor for business", render: () => [
    "Compare local payout amounts, price payroll by destination and check what arrived against the original payment records. Railor does not run transfers.",
    link("Price a payroll", "/business#payroll"), link("Audit a payout", "/business#audit"), link("Review business pricing", "/pricing"),
    link("Check provider eligibility via API", "/docs/api"),
  ] },
  { path: "/guides", title: "Money transfer guides", render: () => [list(guides), "## Comparisons", list(comparisons), "## Destinations", list(countries)] },
  { path: "/docs", title: "Railor developer documentation", render: () => [
    "Search payment routes and compare provider prices without moving funds. For merchant checkout, see the separate " + link("Railor Pay developer guide", "https://pay.railor.xyz/docs") + ".",
    developerResourceLines().join("\n"), agentGuidanceLines().join("\n"),
  ] },
  { path: "/docs/api", title: "Railor API quick reference", render: () => [
    link("OpenAPI specification", "/openapi.json"), agentGuidanceLines().join("\n"), comparison(SEO_PAGES.find(p => p.id === "money-transfer-comparison-api")!).join("\n\n"),
  ] },
  { path: "/docs/mcp", title: "Railor MCP server", render: () => [
    "Ask a read-only assistant to compare a payment route. Include the amount, source and target currencies, country, payout method and customer type. Request the source and timestamp with each price.",
    agentGuidanceLines().join("\n"), link("Server card in Railor's discovery catalog", "/.well-known/ard.json"), link("API schema", "/openapi.json"),
  ] },
  { path: "/docs/pricing", title: "How Railor compares prices", render: () => [
    "An account quote can reflect a particular customer. A public calculator can show a different price. A published fee schedule models charges from stated terms, while a reference rate alone cannot establish what arrives.",
    "Check the source, timestamp and coverage of fees. Missing charges are unknown. Confirm estimates directly with the provider.", coverageCountLines().join("\n"),
    link("View the provider source directory", "/docs/pricing"), link("Compare the same amount", "/prices"),
  ] },
];

const documents = [...reference, ...comparisons, ...guides, ...countries];
export const markdownCatalog = new Map(documents.map(doc => [markdownPath(doc.path), doc]));

export function markdownIndex() {
  return [
    "# Railor Markdown library", SITE_DESCRIPTION, link("Website", "/"), link("AI index", "/llms.txt"),
    "## Tools and documentation", list(reference), "## Comparisons", list(comparisons), "## Guides", list(guides), "## Destinations", list(countries),
  ].join("\n\n") + "\n";
}

export function renderDocument(doc: Document) {
  const content = doc.render().filter(Boolean).join("\n\n").replace(/\]\(\/(?!\/)/g, "](" + siteOrigin() + "/");
  return `# ${doc.title}\n\n[Railor · Original page](${absoluteUrl(doc.path)})\n\n${content}\n\n${link("Markdown library", "/markdown/index.md")}\n`;
}
