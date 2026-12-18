"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, Copy, UserMinus } from "lucide-react";
import { cn } from "@railor/ui";
import { removeTeamMember, revokeTeamInvite, setMemberRole, switchWorkspace } from "../../app/app/settings/actions";

const ROLE_HINT: Record<string, string> = {
  owner: "Everything, including ownership",
  admin: "Manage people, keys and policies",
  member: "Search, monitor, evaluate",
  viewer: "Read-only",
};

interface Member {
  userId: string;
  email: string;
  name: string | null;
  role: string;
  joinedAt: string | null;
}

interface PendingInvite {
  token: string;
  email: string;
  role: string;
  expiresAt: string;
  url: string;
}

function useAction() {
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const router = useRouter();
  const run = <T,>(work: () => Promise<{ ok: true; data?: T } | { ok: false; error: string }>, onOk?: (data?: T) => void) => {
    setError("");
    start(async () => {
      const result = await work();
      if (!result.ok) setError(result.error);
      else {
        onOk?.(result.data);
        router.refresh();
      }
    });
  };
  return { pending, error, run };
}

function CopyLink({ url }: { url: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(url);
          setCopied(true);
          window.setTimeout(() => setCopied(false), 1600);
        } catch {
          window.prompt("Copy this invite link", url);
        }
      }}
      className="inline-flex items-center gap-1.5 rounded-full border border-[var(--color-line)] px-2.5 py-1 text-[12px] font-semibold transition hover:border-[var(--color-line-strong)]"
    >
      {copied ? <Check size={13} /> : <Copy size={13} />}
      {copied ? "Copied" : "Copy link"}
    </button>
  );
}

export function TeamPanel({
  members,
  invites,
  currentUserId,
  currentRole,
}: {
  members: Member[];
  invites: PendingInvite[];
  currentUserId: string;
  currentRole: string | null;
}) {
  const manage = currentRole === "owner" || currentRole === "admin";
  const memberAction = useAction();

  return (
    <div className="flex flex-col gap-5">
      <ul className="flex flex-col divide-y divide-[var(--color-line)]">
        {members.map((m) => {
          const self = m.userId === currentUserId;
          const editable = manage && !(m.role === "owner" && currentRole !== "owner");
          return (
            <li key={m.userId} className="flex flex-wrap items-center gap-x-2.5 gap-y-2 py-2.5 sm:gap-x-3 sm:py-3">
              <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-[var(--color-sand)] text-[11.5px] font-bold text-[var(--color-ink-soft)] sm:size-8 sm:text-[12px]">
                {(m.name || m.email).charAt(0)}
              </span>
              <span className="flex min-w-[min(130px,75%)] flex-1 flex-col">
                <span className="truncate text-[13px] font-medium text-[var(--color-ink)] sm:text-[13.5px]">
                  {m.name || m.email}
                  {self ? <span className="ml-1.5 text-[11.5px] font-normal text-[var(--color-muted)] sm:text-[12.5px]">(you)</span> : null}
                </span>
                {m.name ? <span className="truncate text-[11.5px] text-[var(--color-muted)] sm:text-[12px]">{m.email}</span> : null}
              </span>
              {editable && !self ? (
                <div className="flex shrink-0 items-center gap-1">
                  <select
                    aria-label={`Role for ${m.email}`}
                    className="min-h-10 rounded-xl border border-[var(--color-line-strong)] px-2 text-[13px] capitalize"
                    disabled={memberAction.pending}
                    value={m.role}
                    onChange={event => {
                      const role = event.target.value;
                      memberAction.run(() => setMemberRole(m.userId, role));
                    }}
                  >
                    {(currentRole === "owner" ? ["owner", "admin", "member", "viewer"] : ["admin", "member", "viewer"]).map(role => (
                      <option key={role} value={role}>{role.charAt(0).toUpperCase() + role.slice(1)}</option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={memberAction.pending}
                    onClick={() => {
                      if (window.confirm(`Remove ${m.email} from this workspace?`)) {
                        memberAction.run(() => removeTeamMember(m.userId));
                      }
                    }}
                    className="inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[11.5px] text-[var(--color-muted)] transition hover:bg-[var(--color-bad-bg)] hover:text-[var(--color-bad)] sm:text-[12px]"
                  >
                    <UserMinus size={13} /> Remove
                  </button>
                </div>
              ) : (
                <div className="flex shrink-0 items-center gap-1.5">
                  <span title={ROLE_HINT[m.role]} className="rounded-full border border-[var(--color-line)] px-2.5 py-0.5 text-[11.5px] capitalize text-[var(--color-ink-soft)] sm:text-[13px]">
                    {m.role}
                  </span>
                  {self ? (
                    <button
                      type="button"
                      disabled={memberAction.pending}
                      onClick={() => {
                        if (window.confirm("Leave this workspace? You'll need a new invite to come back.")) {
                          memberAction.run(() => removeTeamMember(m.userId));
                        }
                      }}
                      className="inline-flex items-center gap-1 rounded-full px-2 py-1 text-[11.5px] text-[var(--color-muted)] transition hover:bg-[var(--color-bad-bg)] hover:text-[var(--color-bad)] sm:px-2.5 sm:text-[12px]"
                    >
                      <UserMinus size={13} /> Leave
                    </button>
                  ) : null}
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {memberAction.error ? <p role="alert" className="text-[12.5px] text-[var(--color-bad)]">{memberAction.error}</p> : null}

      {invites.length ? (
        <div className="flex flex-col gap-2">
          <p className="text-[12.5px] font-bold text-[var(--color-faint)]">Pending invitations</p>
          <ul className="flex flex-col divide-y divide-[var(--color-line)] rounded-xl border border-[var(--color-line)]">
            {invites.map((i) => (
              <li key={i.token} className="flex flex-wrap items-center gap-2 px-3 py-2.5 text-[12.5px] sm:text-[13px]">
                <span className="min-w-[min(140px,100%)] flex-1 truncate font-medium">{i.email}</span>
                <span className="rounded-full border border-[var(--color-line)] px-2 py-0.5 text-[11.5px] capitalize sm:text-[12.5px]">{i.role}</span>
                <span className="text-[11.5px] text-[var(--color-muted)] sm:text-[13px]">expires {new Date(i.expiresAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" })}</span>
                <CopyLink url={i.url} />
                {manage ? (
                  <button
                    type="button"
                    onClick={() => memberAction.run(() => revokeTeamInvite(i.token))}
                    className={cn("rounded-full px-2.5 py-1 text-[11.5px] text-[var(--color-muted)] transition hover:bg-[var(--color-bad-bg)] hover:text-[var(--color-bad)] sm:text-[12px]")}
                  >
                    Revoke
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}

export function WorkspaceSwitcher({ workspaces, currentId }: { workspaces: Array<{ id: string; name: string; role: string }>; currentId: string }) {
  const action = useAction();
  return (
    <div className="flex w-full flex-col gap-2">
      <ul className="flex flex-col gap-1.5">
        {workspaces.map((w) => {
          const current = w.id === currentId;
          return (
            <li key={w.id}>
              <button
                type="button"
                disabled={current || action.pending}
                onClick={() => action.run(() => switchWorkspace(w.id))}
                className={cn(
                  "flex w-full items-center gap-2.5 rounded-xl border px-3 py-2 text-left transition sm:gap-3 sm:py-2.5",
                  current ? "border-[var(--color-orange)]/40 bg-[var(--color-lavender)]" : "border-[var(--color-line)] hover:border-[var(--color-line-strong)] hover:bg-[var(--color-paper)]",
                )}
              >
                <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-[var(--color-ink)] text-[11.5px] font-bold text-white sm:text-[12px]">{w.name.charAt(0)}</span>
                <span className="min-w-0 flex-1 truncate text-[13px] font-medium sm:text-[13.5px]">{w.name}</span>
                <span className="shrink-0 text-[12px] capitalize text-[var(--color-muted)] sm:text-[13px]">{current ? "Current" : w.role}</span>
              </button>
            </li>
          );
        })}
      </ul>
      {action.error ? <p role="alert" className="text-[12.5px] text-[var(--color-bad)]">{action.error}</p> : null}
    </div>
  );
}
