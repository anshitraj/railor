import type { Viewport } from "next";
import { ensureMigrated } from "@railor/database";
import { onQuota } from "../../../lib/public-availability";
import { getSession } from "../../../lib/auth";
import { getOrgTestKey } from "../../../lib/org";
import { DocsShell } from "../../../components/docs/docs-sidebar";
import { DocsKeyCard } from "../../../components/docs/docs-key-card";
import { DocsPager } from "../../../components/docs/docs-pager";
import { DocsToc } from "../../../components/docs/docs-toc";
import { AgentResources } from "../../../components/docs/agent-resources";
import "./manual.css";

export const dynamic = "force-dynamic";
export const viewport: Viewport = { initialScale: 1, themeColor: "#ffffff" };

export default async function DocsLayout({ children }: { children: React.ReactNode }) {
  const available = await ensureMigrated().then(() => true, onQuota(false));
  const session = available ? await getSession() : null;
  const key = session?.organization ? await getOrgTestKey(session.organization.id, session.role) : null;
  return (
    <DocsShell signedIn={Boolean(session)} keyCard={key ? <DocsKeyCard apiKey={key} /> : null}>
      <main id="main">
        <article id="docs-article" className="docs-prose">{children}</article>
        <DocsPager />
        <AgentResources />
      </main>
      <DocsToc articleId="docs-article" />
    </DocsShell>
  );
}
