"use client";

import { useEffect, useState } from "react";
import { Player } from "@remotion/player";
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";

export type InvoiceScanProps = {
  fileName: string;
  fileSizeLabel: string;
  fileExt: string;
  kind: "invoice" | "receipt";
  completed: boolean;
};

export const INVOICE_SCAN_STAGES = [
  { start: 0, end: 34, label: "Checking file format & pages", doneLabel: "Format verified" },
  { start: 34, end: 72, label: "Checking invoice number & client", doneLabel: "Fields located" },
  { start: 72, end: 112, label: "Checking currency, total & due date", doneLabel: "Amounts read" },
  { start: 112, end: 146, label: "Checking payout corridor & FX rails", doneLabel: "Corridor matched" },
  { start: 146, end: 180, label: "Finalizing upload & filling form", doneLabel: "Uploaded" },
] as const;

const FPS = 30;
const DURATION_IN_FRAMES = 180;

export function InvoiceScanComposition({
  fileName,
  fileSizeLabel,
  fileExt,
  kind,
  completed,
}: InvoiceScanProps) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const effectiveFrame = completed ? DURATION_IN_FRAMES : frame;
  const beamProgress = (frame % 75) / 75;
  const beamY = interpolate(beamProgress, [0, 0.5, 1], [24, 152, 24]);

  const progressPct = completed
    ? 100
    : Math.round(interpolate(effectiveFrame, [0, DURATION_IN_FRAMES - 1], [6, 94], { extrapolateRight: "clamp" }));

  const badgeScale = spring({
    frame: completed ? Math.min(20, frame) : Math.max(0, effectiveFrame - 150),
    fps,
    config: { damping: 14, stiffness: 180 },
  });

  const displayName = fileName.length > 24 ? `${fileName.slice(0, 21)}…` : fileName;

  return (
    <AbsoluteFill
      style={{
        backgroundColor: "#FAF8F4",
        color: "#181714",
        fontFamily: "var(--font-sans, Inter, system-ui, sans-serif)",
        padding: 20,
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        boxSizing: "border-box",
      }}
    >
      <div style={{ display: "flex", gap: 18, alignItems: "stretch", flex: 1, minHeight: 0 }}>
        {/* Left: Document blueprint card + moving scan beam */}
        <div
          style={{
            width: 214,
            flexShrink: 0,
            borderRadius: 10,
            border: "1px solid #E5DFD5",
            backgroundColor: "#FFFFFF",
            padding: "14px 14px 12px",
            position: "relative",
            overflow: "hidden",
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            boxShadow: "0 2px 10px -6px rgba(24, 23, 20, 0.12)",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 6 }}>
            <span
              style={{
                display: "inline-flex",
                alignItems: "center",
                padding: "2px 7px",
                borderRadius: 4,
                backgroundColor: "#181714",
                color: "#FAF8F4",
                fontSize: 10,
                fontWeight: 700,
                letterSpacing: "0.06em",
                fontFamily: "var(--font-mono, ui-monospace, monospace)",
              }}
            >
              {fileExt}
            </span>
            <span
              style={{
                fontSize: 10,
                fontWeight: 600,
                color: "#767168",
                textTransform: "uppercase",
                letterSpacing: "0.06em",
                fontFamily: "var(--font-mono, ui-monospace, monospace)",
              }}
            >
              {kind}
            </span>
          </div>

          <div style={{ display: "grid", gap: 7, marginTop: 10 }}>
            {[0, 1, 2, 3].map((rowIndex) => {
              const rowY = 58 + rowIndex * 22;
              const dist = Math.abs(beamY - rowY);
              const lit = !completed && dist < 18;
              const doneBar = completed || effectiveFrame > (rowIndex + 1) * 34;
              return (
                <div
                  key={rowIndex}
                  style={{
                    height: 8,
                    borderRadius: 3,
                    width: rowIndex === 0 ? "88%" : rowIndex === 1 ? "64%" : rowIndex === 2 ? "92%" : "52%",
                    backgroundColor: doneBar ? "#D6EBDC" : lit ? "#F6D5C4" : "#EFEBE3",
                    transition: "background-color 120ms linear",
                  }}
                />
              );
            })}
          </div>

          <div style={{ marginTop: 12, paddingTop: 8, borderTop: "1px solid #EFEBE3" }}>
            <div style={{ fontSize: 11.5, fontWeight: 600, color: "#181714", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
              {displayName}
            </div>
            <div style={{ fontSize: 10.5, color: "#767168", marginTop: 2, fontFamily: "var(--font-mono, ui-monospace, monospace)" }}>
              {fileSizeLabel}
            </div>
          </div>

          {!completed ? (
            <div
              style={{
                position: "absolute",
                left: 0,
                right: 0,
                top: beamY,
                height: 2,
                background: "linear-gradient(90deg, rgba(194,65,12,0.08), #C2410C 50%, rgba(194,65,12,0.08))",
                boxShadow: "0 0 12px 2px rgba(194, 65, 12, 0.35)",
              }}
            />
          ) : (
            <div
              style={{
                position: "absolute",
                right: 10,
                bottom: 12,
                padding: "3px 8px",
                borderRadius: 999,
                backgroundColor: "#DCFCE7",
                border: "1px solid #86EFAC",
                color: "#15803D",
                fontSize: 10,
                fontWeight: 700,
                transform: `scale(${Math.max(0.85, Math.min(1, badgeScale))})`,
              }}
            >
              Ready
            </div>
          )}
        </div>

        {/* Right: Multi-stage checks */}
        <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", justifyContent: "space-between", paddingBlock: 2 }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 6 }}>
            <span
              style={{
                fontSize: 11,
                fontWeight: 650,
                letterSpacing: "0.05em",
                textTransform: "uppercase",
                color: completed ? "#15803D" : "#767168",
                fontFamily: "var(--font-mono, ui-monospace, monospace)",
              }}
            >
              {completed ? "Upload complete" : "Verifying document"}
            </span>
            <span
              style={{
                fontSize: 11.5,
                fontWeight: 700,
                color: completed ? "#15803D" : "#181714",
                fontVariantNumeric: "tabular-nums",
                fontFamily: "var(--font-mono, ui-monospace, monospace)",
              }}
            >
              {progressPct}%
            </span>
          </div>

          <div style={{ display: "grid", gap: 6 }}>
            {INVOICE_SCAN_STAGES.map((stage, index) => {
              const isDone = completed || effectiveFrame >= stage.end;
              const isActive = !completed && effectiveFrame >= stage.start && effectiveFrame < stage.end;
              const pulse = isActive ? 0.45 + 0.55 * Math.abs(Math.sin(frame / 4)) : 1;

              return (
                <div
                  key={stage.label}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 10,
                    padding: "5px 9px",
                    borderRadius: 6,
                    backgroundColor: isActive ? "#FFFFFF" : "transparent",
                    border: isActive ? "1px solid #E5DFD5" : "1px solid transparent",
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
                    <span
                      style={{
                        width: 15,
                        height: 15,
                        borderRadius: "50%",
                        display: "inline-flex",
                        alignItems: "center",
                        justifyContent: "center",
                        flexShrink: 0,
                        backgroundColor: isDone ? "#15803D" : isActive ? "#C2410C" : "#E6E0D6",
                        opacity: isActive ? pulse : 1,
                        color: "#FFFFFF",
                        fontSize: 9,
                        fontWeight: 700,
                      }}
                    >
                      {isDone ? "✓" : index + 1}
                    </span>
                    <span
                      style={{
                        fontSize: 12.2,
                        fontWeight: isActive || isDone ? 600 : 500,
                        color: isDone || isActive ? "#181714" : "#8A847B",
                        whiteSpace: "nowrap",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                      }}
                    >
                      {stage.label}
                    </span>
                  </div>
                  <span
                    style={{
                      fontSize: 10.5,
                      fontWeight: 600,
                      flexShrink: 0,
                      fontFamily: "var(--font-mono, ui-monospace, monospace)",
                      color: isDone ? "#15803D" : isActive ? "#C2410C" : "#B3ADA3",
                    }}
                  >
                    {isDone ? stage.doneLabel : isActive ? "Checking…" : "Queued"}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Bottom hairline progress bar */}
      <div style={{ marginTop: 12, height: 3, borderRadius: 2, backgroundColor: "#E6E0D6", overflow: "hidden" }}>
        <div
          style={{
            height: "100%",
            width: `${progressPct}%`,
            backgroundColor: completed ? "#15803D" : "#C2410C",
            borderRadius: 2,
          }}
        />
      </div>
    </AbsoluteFill>
  );
}

export function InvoiceScanPlayer(props: InvoiceScanProps) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  return (
    <div
      style={{
        border: "1px solid var(--color-line)",
        borderRadius: 10,
        overflow: "hidden",
        backgroundColor: "#FAF8F4",
      }}
      role="status"
      aria-label={props.completed ? `${props.fileName} uploaded` : `Checking and uploading ${props.fileName}`}
    >
      {mounted ? (
        <Player
          component={InvoiceScanComposition}
          inputProps={props}
          durationInFrames={DURATION_IN_FRAMES}
          fps={FPS}
          compositionWidth={640}
          compositionHeight={228}
          autoPlay
          initiallyMuted
          loop={!props.completed}
          initialFrame={props.completed ? DURATION_IN_FRAMES - 15 : 0}
          controls={false}
          clickToPlay={false}
          style={{ width: "100%", height: "auto", display: "block" }}
        />
      ) : (
        <div style={{ padding: "14px 16px", display: "grid", gap: 6 }}>
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12.5, fontWeight: 600 }}>
            <span>{props.fileName}</span>
            <span>{props.fileSizeLabel}</span>
          </div>
          <ul style={{ margin: 0, padding: 0, listStyle: "none", display: "grid", gap: 4, fontSize: 12, color: "var(--color-muted)" }}>
            {INVOICE_SCAN_STAGES.map((stage) => (
              <li key={stage.label}>{props.completed ? stage.doneLabel : stage.label}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
