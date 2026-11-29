"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button, Card, SmartPicker, type PickerOption } from "@railor/ui";
import { controlCommand } from "../../app/app/control-actions";
import { FieldBlock, PresetChip, Segmented } from "./form-kit";
import { ProviderLogo } from "./provider-logo";
import {
  IntentBuilder,
  defaultIntentDraft,
  intentFromDraft,
  missingIntentFields,
  type IntentDraft,
  type IntentOptions,
} from "./intent-builder";

const field = "product-field";

const providerMark = (option: PickerOption) => <ProviderLogo slug={option.value} name={option.label} size={18} />;

export function useCommand() {
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const [data, setData] = useState<unknown>();
  const router = useRouter();
  function run(value: unknown, onResult?: (data: unknown) => void) {
    setError("");
    start(async () => {
      try {
        const result = await controlCommand(value);
        if (!result.ok) setError(humanError(result.error));
        else {
          setData(result.data ?? { saved: true });
          onResult?.(result.data);
          if (result.href) router.push(result.href);
          else router.refresh();
        }
      } catch {
        setError("Connection failed. Please retry.");
      }
    });
  }
  return { pending, error, data, run, setError };
}

/** Server error codes arrive as lower-case words; show people a sentence. */
function humanError(code?: string) {
  if (!code) return "Action failed.";
  const known: Record<string, string> = {
    active_policy_required: "Those rules aren't turned on yet. Turn them on in Rules first.",
    policy_not_found: "Those rules no longer exist.",
    version_not_activatable: "That version can't be turned on.",
    decision_not_found: "That check could not be found in this workspace.",
    forbidden: "Your role can't do that. Ask a workspace owner or admin.",
    organization_required: "Finish creating your workspace first.",
    self_approval_forbidden: "You asked for this payment, so a different owner or admin has to approve it.",
    approval_expired: "This request has expired. Check the payment again to ask for a new approval.",
    approval_already_resolved: "Someone has already reviewed this.",
    revalidation_required: "This check is out of date. Open it and check again before approving.",
    decision_changed_revalidate_first: "Something changed since this payment was checked. Open it and check again before approving.",
    policy_changed_revalidate_first: "Your rules changed since this payment was checked. Open it and check again before approving.",
  };
  return known[code.replaceAll(" ", "_")] ?? code.replaceAll("_", " ");
}

export function DecisionForm({
  policies,
  providers,
  options,
  entityCountry = "IN",
}: {
  policies: Array<{ id: string; name: string }>;
  providers: Array<{ slug: string; name: string }>;
  options: IntentOptions;
  entityCountry?: string;
}) {
  const [mode, setMode] = useState<"enforce" | "optimize">("enforce");
  const [provider, setProvider] = useState(providers[0]?.slug ?? "");
  const [policyId, setPolicy] = useState(policies[0]?.id ?? "");
  const [intent, setIntent] = useState<IntentDraft>(() => defaultIntentDraft(entityCountry));
  const c = useCommand();
  const missing = [...missingIntentFields(intent), ...(mode === "enforce" && !provider ? ["provider"] : [])];
  const providerOptions: PickerOption[] = providers.map((p) => ({ value: p.slug, label: p.name }));

  return (
    <Card className="product-form">
      <div className="product-panel-head rounded-t-[inherit]">
        <div>
          <h2>Check a payment</h2>
          <p>Describe the payment and Railor checks it against your rules. Nothing is sent.</p>
        </div>
        <span className="product-badge" data-tone="neutral">No transfer</span>
      </div>
      <div className="space-y-6 p-5 sm:p-7">
        {!policies.length ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed border-[var(--color-line-strong)] bg-[var(--color-paper)] p-4">
            <div>
              <p className="text-[14px] font-semibold">Your rules aren&apos;t on yet</p>
              <p className="text-[12.5px] text-[var(--color-muted)]">A payment is checked against rules that are turned on. Set them up first.</p>
            </div>
            <Link href="/app/policies" className="rounded-full bg-[var(--color-ink)] px-4 py-2 text-[13px] font-bold text-white transition hover:bg-[var(--color-orange-deep)]">
              Set up rules →
            </Link>
          </div>
        ) : null}

        <div className="grid gap-5 md:grid-cols-2">
          <FieldBlock label="What to check">
            <Segmented
              label="What to check"
              value={mode}
              onChange={setMode}
              options={[
                { value: "enforce", label: "One provider", hint: "Check the provider you plan to use" },
                { value: "optimize", label: "Best provider", hint: "Rank every provider that passes" },
              ]}
            />
          </FieldBlock>
          {policies.length ? (
            <FieldBlock label="Rule set">
              {policies.length <= 3 ? (
                <Segmented label="Rule set" value={policyId} onChange={setPolicy} options={policies.map((p) => ({ value: p.id, label: p.name }))} />
              ) : (
                <SmartPicker
                  options={policies.map((p) => ({ value: p.id, label: p.name }))}
                  value={policyId ? [policyId] : []}
                  onChange={(next) => setPolicy(next[0] ?? "")}
                  suggestionCount={4}
                />
              )}
            </FieldBlock>
          ) : null}
        </div>

        {mode === "enforce" ? (
          <FieldBlock label="Provider" hint="The provider you plan to send this payment through.">
            <SmartPicker
              renderMark={providerMark}
              options={providerOptions}
              value={provider ? [provider] : []}
              onChange={(next) => setProvider(next[0] ?? "")}
              placeholder="Search providers…"
              suggestionCount={5}
            />
          </FieldBlock>
        ) : null}

        <IntentBuilder value={intent} onChange={setIntent} options={options} detectedEntity={entityCountry} />

        <div className="flex flex-wrap items-center gap-3">
          <Button
            disabled={c.pending || !policyId || missing.length > 0}
            onClick={() => c.run({ action: "decision", mode, provider, policyId, intent: intentFromDraft(intent) })}
          >
            {c.pending ? "Checking…" : "Check payment"}
          </Button>
          {missing.length ? <span className="text-[12px] text-[var(--color-muted)]">Still needed: {missing.join(", ")}.</span> : null}
        </div>
        {c.error && <p role="alert" className="text-sm text-red-700">{c.error}</p>}
      </div>
    </Card>
  );
}

export function ControlButton({
  command,
  children,
  variant,
}: {
  command: Record<string, unknown>;
  children: React.ReactNode;
  variant?: "primary" | "secondary" | "ghost";
}) {
  const c = useCommand();
  return (
    <span className="inline-flex flex-col gap-2">
      <Button size="sm" variant={variant} disabled={c.pending} onClick={() => c.run(command)}>
        {c.pending ? "Working…" : children}
      </Button>
      {c.error && <span role="alert" className="text-sm text-red-700">{c.error}</span>}
    </span>
  );
}

export type ReviewAction = "approve" | "reject" | "revoke";
export const REVIEW_ACTIONS: Record<ReviewAction, { label: string; notes: string[] }> = {
  approve: { label: "Approve", notes: ["Route and price reviewed", "Amount is as expected", "I know who is being paid"] },
  reject: { label: "Reject", notes: ["Information is too old", "Provider not approved for this route", "Needs more information"] },
  revoke: { label: "Withdraw approval", notes: ["Conditions changed since approval", "Approved by mistake"] },
};

export function ApprovalReview({ id, status }: { id: string; status: string }) {
  const [comment, setComment] = useState("");
  const c = useCommand();
  if (!["pending", "approved"].includes(status)) return null;
  const actions: ReviewAction[] = status === "pending" ? ["approve", "reject"] : ["revoke"];
  const suggestions = actions.flatMap((action) => REVIEW_ACTIONS[action].notes);
  return (
    <div className="space-y-3">
      <label className="block text-sm">
        Review comment
        <textarea className={field} value={comment} onChange={(e) => setComment(e.target.value)} />
      </label>
      <div className="flex flex-wrap gap-1.5">
        {suggestions.map((note) => (
          <PresetChip key={note} active={comment === note} onClick={() => setComment(note)}>
            {note}
          </PresetChip>
        ))}
      </div>
      <div className="flex gap-2">
        {actions.map((review) => (
          <Button key={review} variant={review === "approve" ? "primary" : "secondary"} disabled={c.pending || !comment.trim()} title={comment.trim() ? undefined : "Add a short comment first (pick one above or write your own)"} onClick={() => c.run({ action: "approval", id, review, comment })}>
            {REVIEW_ACTIONS[review].label}
          </Button>
        ))}
      </div>
      {c.error && <p role="alert" className="text-red-700">{c.error}</p>}
    </div>
  );
}
