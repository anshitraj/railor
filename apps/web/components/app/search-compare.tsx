"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Bot } from "lucide-react";
import type { RankingPreset } from "@railor/types";
import type { SearchPreviewResult } from "@railor/core";
import { controlCommand } from "../../app/app/control-actions";
import { InfrastructureResults } from "./infrastructure-results";
import { defaultIntentDraft, intentFromDraft, type IntentDraft, type IntentOptions } from "./intent-builder";
import { SearchRequestWizard } from "./search-request-wizard";
import type { SavedSetupPolicy } from "../../lib/workspace-policy-setup";
import { exploreRouteHref } from "../../lib/explore-route";
import { COMING_SOON } from "../../lib/coming-soon";

export function SearchCompare({ policies, options, entityCountry, canDecide, defaultEmail, savedPolicy = null, canEditPolicies = false, prefill }: {
  policies: Array<{ id: string; name: string }>; options: IntentOptions; entityCountry: string; canDecide: boolean; defaultEmail?: string;
  savedPolicy?: SavedSetupPolicy | null; canEditPolicies?: boolean;
  /** A question carried over from the public site, with whatever Railor understood of it. */
  prefill?: { text: string; draft: Partial<IntentDraft> };
}) {
  const [intent, setIntent] = useState<IntentDraft>(() => ({ ...defaultIntentDraft(entityCountry), ...prefill?.draft }));
  const [preference, setPreference] = useState<RankingPreset>("balanced");
  const [policyId, setPolicyId] = useState(policies[0]?.id ?? "");
  const [preview, setPreview] = useState<SearchPreviewResult | null>(null);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const router = useRouter();
  const results = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (preview) { results.current?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth", block: "start" }); results.current?.focus({ preventScroll: true }); }
  }, [preview]);

  function runSearch() {
    setError(""); setPreview(null);
    if (!policyId) { router.push(exploreRouteHref({ ...intentFromDraft(intent), preference }, preference)); return; }
    start(async () => {
      try {
        const result = await controlCommand({ action: "search_preview", intent: { ...intentFromDraft(intent), preference }, policyId });
        if (!result.ok) setError(result.error ?? "Search failed. Please retry.");
        else setPreview(result.data as SearchPreviewResult);
      } catch { setError("The connection dropped. Please try again."); }
    });
  }
  function decide(provider: string) {
    if (!preview) return;
    setError("");
    start(async () => {
      try {
        const result = await controlCommand({ action: "decision", intent: preview.intent, policyId: preview.policyId, mode: "enforce", provider });
        if (!result.ok) setError(result.error ?? "Decision failed. Please retry.");
        else if (result.href) router.push(result.href);
      } catch { setError("The connection dropped. Please try again."); }
    });
  }

  return <div className="product-page space-y-7">
    <header className="search-intro"><div><p className="product-eyebrow">Search & compare</p><h1 style={{ fontSize: "clamp(22px, 3vw, 42px)" }}>Find your route.</h1>
      <p>A few simple choices. Explore coverage and compare providers. Team rules are optional.</p></div>
      {COMING_SOON.agent ? null : <Link className="search-agent-link" href="/app/agent"><Bot size={20} /><span><strong>Prefer to describe it?</strong><small>Ask the Railor Agent</small></span><ArrowRight size={17} /></Link>}</header>
    {prefill ? <p role="status" className="search-carried"><strong>From your search:</strong> “{prefill.text}”. {Object.keys(prefill.draft).length ? "We filled in what we understood — check each step, then compare." : "Pick the details below to compare routes."}</p> : null}
    <SearchRequestWizard value={intent} onChange={(next) => { setIntent(next); setPreview(null); setError(""); }} options={options}
      policies={policies} policyId={policyId} onPolicyChange={(next) => { setPolicyId(next); setPreview(null); setError(""); }}
      preference={preference} onPreferenceChange={(next) => { setPreference(next); setPreview(null); setError(""); }}
      savedPolicy={savedPolicy} canEditPolicies={canEditPolicies} busy={pending} onSearch={runSearch} />
    {error ? <p role="alert" className="search-error">{error}</p> : null}
    {pending && !preview ? <div role="status" className="search-progress"><span className="search-progress-dot" /><div><strong>Checking evidence and company policy</strong><p>Quotes are requested only where pricing access is available.</p></div></div> : null}
    {preview ? <div ref={results} tabIndex={-1} aria-label="Route comparison results" style={{ scrollMarginTop: 90, outline: "none" }}><InfrastructureResults preview={preview} canDecide={canDecide} busy={pending} defaultEmail={defaultEmail} onSelect={decide} /></div> : null}
  </div>;
}
