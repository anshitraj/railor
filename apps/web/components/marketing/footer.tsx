import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { RailorLogo } from "../brand";
import { HORIZON_ARCS, HORIZON_NODES, HORIZON_SIZE } from "./footer-horizon-data";
import { SOCIAL_LINKS } from "../../lib/social";
import styles from "./footer.module.css";

const payPrompt = encodeURIComponent("Using https://pay.railor.xyz/docs, explain how to accept stablecoin payments with Railor Pay, including processing fees and network requirements.");
const assistants = [
  ["Claude", "claude", "https://claude.ai/new?q="],
  ["ChatGPT", "chatgpt", "https://chatgpt.com/?q="],
  ["Gemini", "gemini-color", "https://gemini.google.com/app?q="],
  ["Perplexity", "perplexity-color", "https://www.perplexity.ai/search?q="],
] as const;

const GROUPS: Array<{ title: string; links: Array<[string, string]> }> = [
  { title: "Product", links: [["Currency converter", "/tools/currency-converter"], ["Compare prices", "/prices"], ["Compare providers", "/tools/compare"], ["Provider benchmarks", "/benchmarks"], ["Providers", "/providers"], ["Market coverage", "/coverage"], ["Guides", "/guides"], ["Change feed", "/changes"], ["Pricing", "/pricing"]] },
  { title: "Developers", links: [["Widget library", "/tools/fx-widget"], ["Documentation", "/docs"], ["API reference", "/docs/api"], ["SDKs", "/docs/sdks"], ["MCP for AI tools", "/docs/mcp"], ["Changelog", "/docs/changelog"]] },
  { title: "Company", links: [["About", "/company"], ["Trust", "/company/trust"], ["How we earn", "/company/trust#money"], ["Help centre", "/help"], ["Contact us", "/contact"], ["Roadmap", "/company/roadmap"], ["Status", "/status"], ["Terms", "/legal/terms"], ["Privacy", "/legal/privacy"], ["Refunds", "/legal/refunds"]] },
  { title: "Compare", links: [["Compare providers", "/compare-payment-providers"], ["GBP to EUR", "/prices?from=GBP&to=EUR&country=GB&direction=send&destinationCountry=FR"], ["CAD to PHP", "/prices?from=CAD&to=PHP&country=CA&direction=send&destinationCountry=PH"], ["USD to MXN", "/prices?from=USD&to=MXN&country=US&direction=send&destinationCountry=MX"], ["USD to INR", "/usd-to-inr"], ["Send money abroad", "/send-money-abroad"], ["Send to family", "/send-money-to-family"], ["Zero-fee transfers", "/exchange-rate-markup"], ["First-transfer offers", "/first-transfer-offers"], ["Pay contractors", "/contractor-payments"], ["Comparison API", "/money-transfer-comparison-api"], ["Monito alternative", "/monito-alternative"]] },
];

/** One footer for every public page: where to go next, and the plain-language caveat on prices. */
export function MarketingFooter(_props: { counts?: unknown } = {}) {
  return (
    <footer className={styles.footer}>
      <div className={styles.inner}>
        <div className={styles.top}>
          <div className={styles.about}>
            <Link href="/" className={styles.brand} aria-label="Railor home">
              <RailorLogo tone="light" height={42} />
            </Link>
            <p>Compare every way to move money across borders, with the source behind every number.</p>
            <div className={styles.actions}>
              <Link href="/login?intent=start" className={`${styles.primary} press`}>Get started free</Link>
              <Link href="/prices" className={`${styles.secondary} press`}>Compare prices</Link>
            </div>
          </div>
          <nav className={styles.columns} aria-label="Footer">
            {GROUPS.map((group) => (
              <div key={group.title}>
                <p className={styles.columnTitle}>{group.title}</p>
                <ul>
                  {group.links.map(([label, href]) => (
                    <li key={href}><Link href={href}>{label}</Link></li>
                  ))}
                </ul>
              </div>
            ))}
          </nav>
        </div>
        <nav className={styles.assistants} aria-labelledby="pay-assistants">
          <p id="pay-assistants">Ask an assistant about Railor Pay</p>
          <div>
            {assistants.map(([name, icon, url]) => (
              <a key={name} href={url + payPrompt} target="_blank" rel="noopener noreferrer">
                <img src={`/brand/technology/${icon}.svg`} width="18" height="18" loading="lazy" alt="" />
                {name}<ArrowUpRight size={14} aria-hidden />
              </a>
            ))}
          </div>
        </nav>
        <div className={styles.bottom}>
          <p>© {new Date().getFullYear()} Railor. Prices are public quotes, published fees or dated estimates — confirm the final amount with the provider before you send.</p>
          <div className={styles.bottomLinks}>
            <ul className={styles.social} aria-label="Railor on social media">
              <li>
                <a href={SOCIAL_LINKS.x} target="_blank" rel="noopener noreferrer" aria-label="Railor on X">
                  <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="currentColor"><path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" /></svg>
                </a>
              </li>
              <li>
                <a href={SOCIAL_LINKS.github} target="_blank" rel="noopener noreferrer" aria-label="Railor on GitHub">
                  <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="currentColor"><path d="M12 .3a12 12 0 0 0-3.8 23.4c.6.1.8-.3.8-.6v-2c-3.3.7-4-1.6-4-1.6-.6-1.4-1.4-1.8-1.4-1.8-1-.7.1-.7.1-.7 1.2.1 1.8 1.2 1.8 1.2 1 1.8 2.8 1.3 3.5 1 .1-.8.4-1.3.7-1.6-2.7-.3-5.5-1.3-5.5-6 0-1.2.5-2.3 1.3-3.1-.2-.4-.6-1.6 0-3.2 0 0 1-.3 3.3 1.2a11.5 11.5 0 0 1 6 0C17.3 4.6 18.3 5 18.3 5c.7 1.6.2 2.8.1 3.2.8.8 1.3 1.9 1.3 3.1 0 4.6-2.8 5.6-5.5 5.9.5.4.8 1.1.8 2.2v3.3c0 .3.2.7.8.6A12 12 0 0 0 12 .3" /></svg>
                </a>
              </li>
              <li>
                <a href={SOCIAL_LINKS.linkedin} target="_blank" rel="noopener noreferrer" aria-label="Railor on LinkedIn">
                  <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="currentColor"><path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433a2.062 2.062 0 1 1 0-4.125 2.062 2.062 0 0 1 0 4.125zM7.119 20.452H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z" /></svg>
                </a>
              </li>
            </ul>
            <Link href="/status" className={styles.status}><span aria-hidden />Service status<ArrowUpRight size={13} aria-hidden /></Link>
          </div>
        </div>
      </div>
      {/* The sign-off: the dotted Earth rising under the page, money moving along Railor's busiest corridors, and the name set large over it. Decorative only. */}
      <div className={styles.scene} aria-hidden="true">
        <div className={styles.planet}>
          {/* eslint-disable-next-line @next/next/no-img-element -- a static decorative SVG; nothing to optimise */}
          <img className={styles.planetDots} src="/images/footer-horizon.svg" alt="Global money transfer network horizon" width={HORIZON_SIZE.width} height={HORIZON_SIZE.height} loading="lazy" decoding="async" />
          <svg className={styles.planetRoutes} viewBox={`0 0 ${HORIZON_SIZE.width} ${HORIZON_SIZE.height}`} preserveAspectRatio="xMidYMax slice" focusable="false">
            {HORIZON_ARCS.map((arc, index) => (
              <g key={`${arc.from}-${arc.to}`} style={{ "--route": index } as React.CSSProperties}>
                <path className={styles.route} d={arc.d} pathLength={1} />
                <path className={styles.comet} d={arc.d} pathLength={1} />
              </g>
            ))}
            {HORIZON_NODES.map((node, index) => (
              <g key={node.code} transform={`translate(${node.x} ${node.y})`} style={{ "--node": index } as React.CSSProperties}>
                <circle className={styles.cityHalo} r="12" />
                <circle className={styles.city} r="4.5" />
              </g>
            ))}
          </svg>
        </div>
        <p className={styles.wordmark}>
          {"Railor".split("").map((letter, index) => (
            <span key={index} style={{ "--l": index } as React.CSSProperties}>{letter}</span>
          ))}
        </p>
      </div>
    </footer>
  );
}
