"use client";

import { useRecordResult } from "./result-history";

import Link from "next/link";
import { useRef, useState, type ReactNode, type DragEvent } from "react";
import { FileUp, ShieldCheck, Upload } from "lucide-react";
import { InvoiceScanPlayer } from "./invoice-scan-player";
import workflow from "./document-workflow.module.css";
import styles from "./freelancer-workspace.module.css";

const MAX_BYTES = 4 * 1024 * 1024;
const TYPES = ["application/pdf", "image/png", "image/jpeg"];
const MIN_SCAN_MS = 2_200;
const COMPLETE_PAUSE_MS = 450;

function formatFileSize(bytes: number) {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function fileExtension(file: File) {
  if (file.type === "application/pdf") return "PDF";
  if (file.type === "image/png") return "PNG";
  if (file.type === "image/jpeg") return "JPG";
  return file.name.split(".").pop()?.slice(0, 4).toUpperCase() || "DOC";
}

export function DocumentUpload({
  kind,
  manual,
  aiEnabled,
  disabled,
  sharedDemo,
  onProposal,
  onBusyChange,
}: {
  kind: "invoice" | "receipt";
  manual?: ReactNode;
  aiEnabled: boolean;
  disabled: boolean;
  sharedDemo: boolean;
  onProposal: (value: Record<string, unknown>) => void;
  onBusyChange: (busy: boolean) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const runId = useRef(0);
  const record = useRecordResult();
  const [file, setFile] = useState<File | null>(null);
  const [scanPhase, setScanPhase] = useState<"idle" | "scanning" | "done">("idle");
  const [dragging, setDragging] = useState(false);
  const [message, setMessage] = useState("");
  const [failed, setFailed] = useState(false);

  const busy = scanPhase === "scanning" || scanPhase === "done";
  const unavailable = disabled || busy || !aiEnabled;

  function resetInput() {
    runId.current += 1;
    setFile(null);
    setScanPhase("idle");
    setMessage("");
    setFailed(false);
    onBusyChange(false);
    if (input.current) input.current.value = "";
  }

  function choose(value: File | null) {
    setMessage("");
    setFailed(false);
    if (!value) {
      resetInput();
      return;
    }
    if (value.size > MAX_BYTES || !TYPES.includes(value.type)) {
      setFile(null);
      setScanPhase("idle");
      setMessage("Choose a PDF, PNG or JPEG file no larger than 4 MB.");
      setFailed(true);
      return;
    }
    if (input.current) input.current.value = "";
    setFile(value);
    void uploadAndScan(value);
  }

  function drop(event: DragEvent) {
    event.preventDefault();
    setDragging(false);
    if (!unavailable) choose(event.dataTransfer.files[0] ?? null);
  }

  async function uploadAndScan(target: File) {
    if (disabled || !aiEnabled) return;
    const currentRun = ++runId.current;
    const startedAt = Date.now();
    setMessage("");
    setFailed(false);
    setScanPhase("scanning");
    onBusyChange(true);

    try {
      const data = new FormData();
      data.set("file", target);
      data.set("consent", "true");
      data.set("kind", kind);
      const response = await fetch("/api/freelancer/extract", { method: "POST", body: data });
      const result = (await response.json().catch(() => ({}))) as {
        error?: string;
        proposal?: Record<string, unknown>;
      };
      if (!response.ok) {
        const errorMessage =
          response.status === 413 || result.error === "request_too_large"
            ? "This file is too large to upload. Choose a PDF, PNG or JPEG no larger than 4 MB."
            : (result.error ?? "We couldn't read this file. Enter the details manually or try another file.");
        throw new Error(errorMessage);
      }
      if (!result.proposal) {
        throw new Error("We couldn't read this file. Enter the details manually or try another file.");
      }

      const elapsed = Date.now() - startedAt;
      if (elapsed < MIN_SCAN_MS) {
        await new Promise((resolve) => setTimeout(resolve, MIN_SCAN_MS - elapsed));
      }
      if (runId.current !== currentRun) return;

      setScanPhase("done");
      await new Promise((resolve) => setTimeout(resolve, COMPLETE_PAUSE_MS));
      if (runId.current !== currentRun) return;

      if (result.proposal.documentType === "unknown") throw new Error("Use an invoice or a transfer quote showing what you pay and what arrives. Add a receipt to a saved invoice.");
      onProposal(result.proposal);
      record({ kind: "invoice", href: "/app/freelancer", title: result.proposal.documentType === "quote" ? "Transfer quote scanned" : kind === "invoice" ? "Invoice scanned" : "Receipt scanned",
        subtitle: "Document fields extracted for review" });
      const warnings = Array.isArray(result.proposal.warnings) ? result.proposal.warnings : [];
      setMessage(kind === "invoice" ? warnings.join(" ") : `Uploaded & filled. Review every field before saving. ${warnings.join(" ")}`.trim());
      setScanPhase("idle");
    } catch (error) {
      if (runId.current !== currentRun) return;
      setScanPhase("idle");
      setFailed(true);
      setMessage(error instanceof Error ? error.message : "Upload failed. You can still enter the details manually.");
    } finally {
      if (runId.current === currentRun) onBusyChange(false);
    }
  }

  if (!aiEnabled && !sharedDemo && kind === "invoice") {
    return <div className={styles.upload}>
      <strong>Enter invoice details or a transfer quote</strong>
      <p className="my-3 text-sm">Use the amount and currency from your document to check the payout.</p>
      <div className="flex flex-wrap gap-3">{manual}</div>
    </div>;
  }

  if (sharedDemo) {
    return (
      <div className={styles.notice}>
        <ShieldCheck size={18} />
        <div>
          <strong>Keep private documents in your own workspace</strong>
          <p>
            This demo is shared. Use fictional details here, or <Link href="/login">create your own workspace</Link> to upload an invoice or screenshot.
          </p>
        </div>
        {manual}
      </div>
    );
  }

  return (
    <div className={styles.upload}>
      <input
        ref={input}
        hidden
        type="file"
        aria-label={kind === "invoice" ? "Upload invoice or transfer screenshot" : "Upload receipt file"}
        accept="application/pdf,image/png,image/jpeg"
        disabled={unavailable}
        onChange={(e) => choose(e.target.files?.[0] ?? null)}
      />

      {file && busy ? (
        <InvoiceScanPlayer
          fileName={file.name}
          fileSizeLabel={formatFileSize(file.size)}
          fileExt={fileExtension(file)}
          kind={kind}
          completed={scanPhase === "done"}
        />
      ) : (
        <div
          className={styles.dropzone}
          data-dragging={dragging && !unavailable}
          onDragOver={(e) => {
            e.preventDefault();
            if (!unavailable) setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={drop}
        >
          {kind === "invoice" ? <div className={styles.invoiceDrop}>
            <button type="button" disabled={unavailable} className={styles.invoiceArt} onClick={() => input.current?.click()}>
              <strong>{file ? file.name : aiEnabled ? "Upload invoice or screenshot" : "Enter invoice details"}</strong>
            </button>
            <div>
              {aiEnabled && <button type="button" className={workflow.choose} disabled={unavailable} onClick={() => input.current?.click()}>
                <Upload size={16} aria-hidden />{file ? "Replace file" : "Choose file"}
              </button>}
              {manual}
            </div>
            <small>{aiEnabled ? "PDF, PNG or JPEG · Up to 4 MB" : "File scanning is unavailable."}</small>
          </div> : <button
            type="button"
            className={styles.dropTrigger}
            disabled={unavailable}
            onClick={() => input.current?.click()}
          >
            <span className={styles.dropMark} aria-hidden>
              <FileUp size={20} strokeWidth={1.75} />
            </span>
            <span className={styles.dropCopy}>
              <strong>{file ? file.name : `Drop your ${kind} here, or click to upload`}</strong>
              <small>
                {aiEnabled
                  ? "PDF, PNG or JPEG · up to 4 MB · parsed in memory, never stored"
                  : "Document upload parsing is unavailable · enter details manually below"}
              </small>
            </span>
            <span className={styles.dropAction}>
              <Upload size={13} aria-hidden />
              <span>{file ? "Replace file" : "Choose file"}</span>
            </span>
          </button>}
        </div>
      )}

      {message ? (
        <div role={failed ? "alert" : "status"} className={styles.uploadMessage} data-error={failed}>
          <span>{message}</span>
          {failed ? (
            <button type="button" className={styles.retryLink} onClick={resetInput}>
              Clear
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
