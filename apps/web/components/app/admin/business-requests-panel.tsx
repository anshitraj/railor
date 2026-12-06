"use client";

import { useState } from "react";
import { Building2, Check, CheckCircle2, Clock, Globe, Loader2, Mail, ShieldCheck, Users, X, XCircle } from "lucide-react";

export interface AdminBusinessRequestRow {
  id: string;
  organizationId: string;
  workEmail: string;
  companyName: string;
  companyDomain: string;
  domainVerified: boolean;
  teamSize: string;
  referralSource: string | null;
  selectedPlan: string;
  note: string | null;
  status: string;
  reviewNote: string | null;
  reviewedAt: string | null;
  createdAt: string;
  accountEmail: string | null;
  accountName: string | null;
}

export function BusinessRequestsPanel({ initial }: { initial: AdminBusinessRequestRow[] }) {
  const [rows, setRows] = useState(initial);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState("");

  async function decide(id: string, action: "approve" | "reject") {
    setBusyId(id);
    setError("");
    try {
      const response = await fetch(`/api/admin/business-requests/${id}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const body = (await response.json()) as { ok?: boolean; status?: string; error?: string };
      if (!response.ok || !body.ok) {
        setError(body.error ?? "Could not update request.");
        return;
      }
      setRows((prev) =>
        prev.map((row) =>
          row.id === id ? { ...row, status: body.status ?? action, reviewedAt: new Date().toISOString() } : row,
        ),
      );
    } catch {
      setError("Network error while updating request.");
    } finally {
      setBusyId(null);
    }
  }

  const pendingCount = rows.filter((r) => r.status === "pending").length;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="inline-flex items-center gap-2 rounded-full bg-[var(--color-canvas)] px-3.5 py-1.5 text-xs font-semibold text-[var(--color-ink)] ring-1 ring-[var(--color-line)]">
          <Clock size={13} aria-hidden />
          {pendingCount} pending review
        </span>
        {error ? <p className="text-sm font-medium text-[var(--color-bad)]">{error}</p> : null}
      </div>

      {rows.length === 0 ? (
        <div className="rounded-2xl border border-[var(--color-line)] bg-[var(--color-surface)] p-8 text-center">
          <Building2 size={24} className="mx-auto text-[var(--color-muted)]" />
          <p className="mt-3 text-sm font-semibold text-[var(--color-ink)]">No business requests yet</p>
          <p className="mt-1 text-xs text-[var(--color-muted)]">
            When companies apply during onboarding or from a Personal account, their DNS-verified applications land here.
          </p>
        </div>
      ) : (
        <div className="grid gap-3">
          {rows.map((row) => {
            const isBusy = busyId === row.id;
            return (
              <article
                key={row.id}
                className="flex flex-col gap-3 rounded-2xl border border-[var(--color-line)] bg-[var(--color-surface)] p-5 shadow-sm"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-base font-bold text-[var(--color-ink)]">{row.companyName}</h2>
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase ${
                          row.status === "approved"
                            ? "bg-emerald-100 text-emerald-800"
                            : row.status === "rejected"
                              ? "bg-red-100 text-red-800"
                              : "bg-amber-100 text-amber-800"
                        }`}
                      >
                        {row.status === "approved" ? <CheckCircle2 size={11} /> : row.status === "rejected" ? <XCircle size={11} /> : <Clock size={11} />}
                        {row.status}
                      </span>
                      {row.domainVerified ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 ring-1 ring-emerald-200">
                          <ShieldCheck size={11} /> DNS verified
                        </span>
                      ) : null}
                    </div>
                    <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-[var(--color-muted)]">
                      <span className="inline-flex items-center gap-1">
                        <Globe size={12} /> {row.companyDomain}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Mail size={12} /> {row.workEmail}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Users size={12} /> {row.teamSize} people
                      </span>
                      <span>Plan: {row.selectedPlan}</span>
                      {row.referralSource ? <span>Source: {row.referralSource}</span> : null}
                      {row.accountEmail && row.accountEmail !== row.workEmail ? <span>Login: {row.accountEmail}</span> : null}
                    </div>
                    {row.note ? <p className="mt-2 text-xs text-[var(--color-ink-soft)]">Note: {row.note}</p> : null}
                  </div>

                  <div className="flex items-center gap-2">
                    {row.status !== "approved" ? (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void decide(row.id, "approve")}
                        className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[var(--color-ink)] px-4 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-40"
                      >
                        {isBusy ? <Loader2 size={13} className="animate-spin" /> : <Check size={13} />}
                        Approve company
                      </button>
                    ) : null}
                    {row.status === "pending" ? (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void decide(row.id, "reject")}
                        className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[var(--color-line-strong)] bg-white px-3.5 text-xs font-semibold text-[var(--color-bad)] hover:bg-red-50 disabled:opacity-40"
                      >
                        <X size={13} />
                        Reject
                      </button>
                    ) : null}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
