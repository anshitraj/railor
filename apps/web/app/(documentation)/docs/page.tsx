import Link from "next/link";
import { ArrowRight, ArrowUpRight, Code2, Package, Plug, Terminal } from "lucide-react";
import { ProductTour } from "../../../components/docs/overview";
import { pageMetadata } from "../../../lib/seo";

export const metadata = pageMetadata({
  markdown: true,
  title: "Railor documentation",
  description: "Learn to compare transfers, save routes, read provider evidence and integrate Railor with the REST API, SDKs, CLI or MCP.",
  path: "/docs",
});

export default function DocsIndex() {
  return <>
    <header className="manual-hero">
      <div>
        <h1>Railor documentation</h1>
        <p>Compare international transfers, check provider coverage and bring Railor data into your app.</p>
        <div>
          <Link className="manual-action" href="/docs/compare">Compare a transfer <ArrowRight size={16} /></Link>
          <Link className="manual-action" href="/docs/quickstart"><Code2 size={17} />API quickstart</Link>
        </div>
      </div>
      <div className="manual-art" aria-hidden>
        <div /><div /><div><span /></div>
      </div>
    </header>
    <ProductTour />
    <section className="manual-build">
      <h2>Build with Railor</h2>
      <div>
        {[
          { label: "API reference", href: "/docs/api", icon: Code2, detail: "Browse endpoints, request fields and responses." },
          { label: "SDKs", href: "/docs/sdks", icon: Package, detail: "Run a provider search in TypeScript or Python." },
          { label: "CLI", href: "/docs/cli", icon: Terminal, detail: "Compare routes from your terminal." },
          { label: "MCP & AI tools", href: "/docs/mcp", icon: Plug, detail: "Connect your assistant to Railor data." },
        ].map(({ label, href, icon: Icon, detail }) => <Link key={href} href={href}>
          <Icon size={20} /><span><strong>{label}</strong>{detail}</span><ArrowRight size={16} />
        </Link>)}
      </div>
    </section>
    <nav aria-label="More resources" className="manual-resources">
      {[["OpenAPI schema", "/openapi.json"], ["Railor Pay docs", "https://pay.railor.xyz/docs"]].map(([label, url]) =>
        <a key={url} href={url}>{label} <ArrowUpRight size={14} /></a>)}
    </nav>
  </>;
}
