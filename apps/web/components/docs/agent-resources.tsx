"use client";

import { ArrowUpRight, Bot } from "lucide-react";
import { usePathname } from "next/navigation";

export function AgentResources() {
  const path = usePathname().replace(/\/$/, "");
  const files = [
    ["llms.txt", "Start here for public links, API access and instructions for agents."],
    ["llms-full.txt", "Read the longer guide digest with sources and frequently asked questions."],
    ["llmsa.txt", "Use this alternate address for the same index as llms.txt."],
  ];
  return <section className="manual-agents" id="ai-resources" aria-labelledby="agent-title">
    <h2 id="agent-title"><Bot size={22} />Resources for AI agents</h2>
    <p>Share <a href={`/markdown${path}.md`}>this page’s Markdown guide</a> with your assistant, browse the <a href="/markdown/index.md">Markdown library</a> or <a href="/docs/mcp">connect via MCP</a>.</p>
    <ul>
      {files.map(([file, detail]) => <li key={file}>
        <a href={"/" + file}>{file}<ArrowUpRight size={14} /></a>{detail}
      </li>)}
    </ul>
  </section>;
}
