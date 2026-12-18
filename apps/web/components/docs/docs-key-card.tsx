"use client";
import { useState } from "react";
import { KeyRound } from "lucide-react";

export function DocsKeyCard({ apiKey }: { apiKey: string }) {
  const [label, setLabel] = useState("Copy test key");
  return <button type="button" className="manual-action" aria-live="polite" onClick={async () => {
    try {
      await navigator.clipboard.writeText(apiKey);
      setLabel("Copied");
    } catch { setLabel("Copy unavailable"); }
    window.setTimeout(() => setLabel("Copy test key"), 1800);
  }}><KeyRound size={16} />{label}</button>;
}
