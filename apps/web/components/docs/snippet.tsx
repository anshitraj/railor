"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import { Check, Copy } from "lucide-react";
import { TechnologyLogo } from "@railor/ui";

const Language = createContext<{ selected: string; set: (value: string) => void } | null>(null);

export function LinkedExamples({ children }: { children: ReactNode }) {
  const [selected, set] = useState("TypeScript");
  return <Language.Provider value={{ selected, set }}>{children}</Language.Provider>;
}

type Variant = { label: string; code: string; language: string };

// Display tokens as React text. Copy always uses the original, unformatted code.
function highlight(line: string) {
  if (/^\s*(#|\/\/)/.test(line)) return <span className="tok-comment">{line}</span>;
  return line.split(/("(?:\\.|[^"\\])*"|'[^']*'|\b(?:import|from|const|await|new|if|throw|with|as|return|export|function|true|false|async|curl|pnpm|pip|codex|claude)\b|\b\d+\b|\$\w+)/g)
    .map((token, i) => i % 2 ? <span key={i} className={/^["']/.test(token) ? "tok-str" : /^[\d$]/.test(token) ? "tok-val" : "tok-key"}>{token}</span> : token);
}

export function Snippet({ variants, caption }: { variants: Variant[]; caption?: string }) {
  const lang = useContext(Language);
  const [selected, set] = useState("");
  const [message, setMessage] = useState("");
  const active = variants.find(v => v.label === (lang?.selected ?? selected)) ?? variants[0]!;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(active.code);
      setMessage("Copied");
    } catch { setMessage("Select code to copy"); }
    window.setTimeout(() => setMessage(""), 1800);
  };
  return <div className="manual-code">
    <div>
      <div role="group" aria-label="Code examples">
        {variants.map(v => <button type="button" key={v.label} aria-pressed={active === v}
          onClick={() => { (lang?.set ?? set)(v.label); setMessage(""); }}>
          <TechnologyLogo name={v.label} fallbackName={v.language} size={17} />{v.label}
        </button>)}
      </div>
      <button type="button" onClick={copy} aria-live="polite">{message === "Copied" ? <Check size={15} /> : <Copy size={15} />}{message || "Copy"}</button>
    </div>
    <pre key={active.label} tabIndex={0} aria-label={active.label + " example"}><code>
      {active.code.split("\n").map((line, i) => <span className="manual-line" key={i}>{highlight(line)}{"\n"}</span>)}
    </code></pre>
    {caption && <p>{caption}</p>}
  </div>;
}
