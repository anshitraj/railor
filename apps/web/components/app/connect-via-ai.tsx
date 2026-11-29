"use client";

import { useState, useTransition } from "react";
import { Check, ClipboardPaste, Copy, KeyRound, MessageSquareText, Sparkles } from "lucide-react";
import { TechnologyLogoStack } from "@railor/ui";
import { prepareAgentKey } from "../../app/app/developers/actions";
import { AGENT_FIRST_REQUEST, AGENT_KEY_PLACEHOLDER, universalAgentPrompt } from "../../lib/developer-setup";
import { toast } from "../toast";
import { DeveloperHeading } from "./developer-heading";
import { McpClientGallery } from "./mcp-client-gallery";
import styles from "./connect-via-ai.module.css";

const mask = (secret: string) => `${secret.slice(0, 10)}${"•".repeat(12)}`;

export function ConnectViaAi({ baseUrl, canManage, testKey }: { baseUrl: string; canManage: boolean; testKey: string | null }) {
  const [secret, setSecret] = useState(testKey);
  const [includeKey, setIncludeKey] = useState(Boolean(testKey));
  const [copied, setCopied] = useState("");
  const [pending, start] = useTransition();
  const withKey = includeKey && secret;
  const prompt = universalAgentPrompt(baseUrl, withKey ? secret : AGENT_KEY_PLACEHOLDER);
  const preview = withKey ? universalAgentPrompt(baseUrl, mask(secret)) : prompt;

  async function copy(text: string, target: string, message: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(target);
      toast.success(message);
      window.setTimeout(() => setCopied((current) => (current === target ? "" : current)), 1800);
    } catch {
      toast.error("Couldn’t copy", "Your browser blocked the clipboard. Select the prompt and copy it manually.");
    }
  }

  function createKey() {
    start(async () => {
      try {
        const result = await prepareAgentKey();
        if (!result.ok) { toast.error("Couldn’t prepare a key", "Ask a workspace owner or admin to create a test key."); return; }
        setSecret(result.secret);
        setIncludeKey(true);
        toast.success("Test key ready", "It’s included in the prompt below.");
      } catch { toast.error("Couldn’t prepare a key", "The connection dropped. Please try again."); }
    });
  }

  return (
    <div className={styles.page}>
      <DeveloperHeading title="Connect via AI" description="Copy one prompt into your AI tool and it sets Railor up for you." links={[["MCP docs", "/docs/mcp"], ["Docs", "/docs"]]} />

      <section className={styles.hero} aria-labelledby="prompt-title">
        <div className={styles.heroHead}>
          <div>
            <h2 id="prompt-title"><Sparkles size={18} aria-hidden />One prompt, any AI tool</h2>
            <p>Works in Claude Code, Codex, Cursor, VS Code and other agents that can edit their own settings.</p>
          </div>
          <TechnologyLogoStack names={["Claude Code", "Codex", "Cursor", "VS Code"]} size={26} />
        </div>

        <ol className={styles.steps} role="list">
          <li><Copy size={15} aria-hidden /><span>Copy the prompt</span></li>
          <li><ClipboardPaste size={15} aria-hidden /><span>Paste it into your AI tool</span></li>
          <li><MessageSquareText size={15} aria-hidden /><span>Ask for a price comparison</span></li>
        </ol>

        <div className={styles.prompt}>
          <div className={styles.promptBar}>
            <span>Setup prompt</span>
            <button type="button" className={`${styles.copy} press`} onClick={() => copy(prompt, "prompt", "Prompt copied")}>
              {copied === "prompt" ? <Check size={15} aria-hidden /> : <Copy size={15} aria-hidden />}{copied === "prompt" ? "Copied" : "Copy prompt"}
            </button>
          </div>
          <pre tabIndex={0} aria-label="Setup prompt">{preview}</pre>
        </div>

        <div className={styles.keyRow}>
          <KeyRound size={16} aria-hidden />
          {secret ? (
            <>
              <label className={styles.toggle}>
                <input type="checkbox" checked={includeKey} onChange={(event) => setIncludeKey(event.target.checked)} />
                <span>Include my test key</span>
              </label>
              <small>{includeKey ? "The copied prompt contains your test key, so setup works in one paste. Test keys only reach sandbox data." : `The prompt uses ${AGENT_KEY_PLACEHOLDER}. Replace it with your own key before you run it.`}</small>
            </>
          ) : canManage ? (
            <>
              <span>No test key yet.</span>
              <button type="button" className={styles.link} disabled={pending} onClick={createKey}>{pending ? "Creating…" : "Create a test key and add it"}</button>
            </>
          ) : <small>Ask a workspace owner or admin for a test key, then replace {AGENT_KEY_PLACEHOLDER} in the prompt.</small>}
        </div>
      </section>

      <section className={styles.try} aria-labelledby="try-title">
        <div>
          <h2 id="try-title">Then try asking</h2>
          <p>“{AGENT_FIRST_REQUEST}”</p>
        </div>
        <button type="button" className={`${styles.ghost} press`} onClick={() => copy(AGENT_FIRST_REQUEST, "ask", "Question copied")}>
          {copied === "ask" ? <Check size={15} aria-hidden /> : <Copy size={15} aria-hidden />}{copied === "ask" ? "Copied" : "Copy"}
        </button>
      </section>

      <McpClientGallery baseUrl={baseUrl} />
    </div>
  );
}
