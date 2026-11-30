"use client";

import { DeveloperHeading } from "./developer-heading";
import { AgentSetup } from "./agent-setup";
import type { SetupClient } from "../../lib/developer-setup";
import styles from "./connect-via-ai.module.css";

/**
 * Connect via AI: pick your tool, connect, then copy one prompt or send it
 * straight to ChatGPT, Claude, Cursor, Antigravity or VS Code.
 */
export function ConnectViaAi({ baseUrl, canManage, initialClient }: { baseUrl: string; canManage: boolean; initialClient: SetupClient }) {
  return (
    <div className={styles.page}>
      <DeveloperHeading title="Connect via AI" description="Choose your AI tool and Railor sets it up with one prompt." links={[["MCP docs", "/docs/mcp"], ["Docs", "/docs"]]} />
      <AgentSetup embedded baseUrl={baseUrl} canManage={canManage} initialClient={initialClient} />
    </div>
  );
}
