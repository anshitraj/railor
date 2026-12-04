"use client";

import Link from "next/link";
import { useRef, useState, type DragEvent } from "react";
import { FileUp, ShieldCheck, Upload } from "lucide-react";
import { InvoiceScanPlayer } from "./invoice-scan-player";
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
  aiEnabled,
  disabled,
  sharedDemo,
  onProposal,
  onBusyChange,
}: {
  kind: "invoice" | "receipt";
  aiEnabled: boolean;
  disabled: boolean;
  sharedDemo: boolean;
  onProposal: (value: Record<string, unknown>) => void;
  onBusyChange: (busy: boolean) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const runId = useRef(0);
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

      onProposal(result.proposal);
      const warnings = Array.isArray(result.proposal.warnings) ? result.proposal.warnings : [];
      setMessage(`Uploaded & filled. Review every field before saving. ${warnings.join(" ")}`.trim());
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

  if (sharedDemo) {
    return (
      <div className={styles.notice}>
        <ShieldCheck size={18} />
        <div>
          <strong>Keep private documents in your own workspace</strong>
          <p>
            This demo is shared. Use fictional details here, or <Link href="/login">create your own workspace</Link> to upload an invoice.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className={styles.upload}>
      <input
        ref={input}
        className="sr-only"
        type="file"
        aria-label={`Upload ${kind} file`}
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
          <button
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
          </button>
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
