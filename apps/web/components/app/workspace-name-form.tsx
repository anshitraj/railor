"use client";

import { useState, useTransition } from "react";
import { updateWorkspaceName } from "../../app/app/settings/actions";

export function WorkspaceNameForm({ initialName }: { initialName: string }) {
  const [name, setName] = useState(initialName);
  const [saved, setSaved] = useState(false);
  const [pending, startTransition] = useTransition();

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      const res = await updateWorkspaceName(name);
      setSaved(Boolean(res.ok));
    });
  };

  return (
    <form onSubmit={submit} className="flex w-full max-w-[420px] items-center gap-2">
      <input
        value={name}
        onChange={(e) => {
          setName(e.target.value);
          setSaved(false);
        }}
        className="h-9 min-w-0 flex-1 rounded-[10px] border border-[var(--color-line-strong)] bg-[var(--color-canvas)] px-3 text-[13.5px] text-[var(--color-ink)] outline-none transition focus:border-[var(--color-orange)] sm:h-10 sm:rounded-xl sm:px-3.5 sm:text-[14.5px]"
        aria-label="Workspace name"
      />
      <button
        type="submit"
        disabled={pending || !name.trim() || name.trim() === initialName}
        title={!name.trim() ? "Enter a workspace name" : name.trim() === initialName ? "Change the name to save" : undefined}
        className="inline-flex h-9 shrink-0 items-center justify-center rounded-full bg-[var(--color-ink)] px-3.5 text-[12.5px] font-semibold text-white transition hover:bg-[var(--color-orange-deep)] disabled:cursor-not-allowed disabled:opacity-45 sm:h-10 sm:px-4 sm:text-[13.5px]"
      >
        {pending ? "Saving…" : saved ? "Saved ✓" : "Save"}
      </button>
    </form>
  );
}
