"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { UserMinus } from "lucide-react";
import { cn } from "@railor/ui";
import { inviteTeammate, removeTeamMember, setMemberRole } from "../../app/app/settings/actions";
import { switchWorkspace } from "./switch-workspace";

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

export function TeamInvitation() {
  const action = useAction();
  const [message, setMessage] = useState("");
  return <form className="mb-4 grid gap-2" onSubmit={event => {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    setMessage("");
    action.run(() => inviteTeammate({ email: String(fields.get("email")), role: String(fields.get("role")) }), result => {
      if (result?.emailed) {
        setMessage("Team invitation sent.");
        form.reset();
      } else setMessage("Email delivery failed. Try sending the invitation again.");
    });
  }}>
    <div className="flex flex-wrap gap-2">
      <input type="email" required name="email" maxLength={320} aria-label="Teammate email" placeholder="Teammate email" className="min-h-10 min-w-0 flex-auto rounded-xl border border-[var(--color-line)] px-3 text-sm" />
      <select name="role" defaultValue="member" aria-label="Workspace role" className="min-h-10 rounded-xl border border-[var(--color-line)] px-3 text-sm">
        <option value="viewer">Viewer</option><option value="member">Member</option><option value="admin">Admin</option>
      </select>
      <button disabled={action.pending} className="min-h-10 rounded-xl bg-[var(--color-ink)] px-4 text-sm font-semibold text-white">
        {action.pending ? "Sending…" : "Invite teammate"}
      </button>
    </div>
    {message && <p role="status" className="text-sm">{message}</p>}
    {action.error && <p role="alert" className="text-sm text-[var(--color-bad)]">{action.error}</p>}
  </form>;
}

export function TeamPanel({
  members,
  currentUserId,
  currentRole,
}: {
  members: Member[];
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
                        if (window.confirm("Leave this workspace? You will lose access to its data.")) {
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

    </div>
  );
}

export function WorkspaceSwitcher({ workspaces, currentId }: { workspaces: Array<{ id: string; name: string; role: string }>; currentId: string }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  return (
    <div className="flex w-full flex-col gap-2">
      <ul className="flex flex-col gap-1.5">
        {workspaces.map((w) => {
          const current = w.id === currentId;
          return (
            <li key={w.id}>
              <button
                type="button"
                disabled={current || pending}
                onClick={() => start(async () => {
                  setError("");
                  const message = await switchWorkspace(w.id);
                  if (message) setError(message);
                })}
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
      {error ? <p role="alert" className="text-[12.5px] text-[var(--color-bad)]">{error}</p> : null}
    </div>
  );
}
