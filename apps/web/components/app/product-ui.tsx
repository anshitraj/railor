import type { ReactNode } from "react";

export function ProductHeader({ eyebrow, title, description, value, valueLabel, action }: { eyebrow: string; title: string; description: string; value?: string | number; valueLabel?: string; action?: ReactNode }) {
  return <header className="product-header">
    <div><span className="product-eyebrow">{eyebrow}</span><h1>{title}</h1><p>{description}</p>{action && <div className="mt-4">{action}</div>}</div>
    {value !== undefined && <div className="product-header-aside"><strong className="tabular">{value}</strong><span>{valueLabel}</span></div>}
  </header>;
}

export function ProductBadge({ status }: { status: string }) {
  const normalized = status.toLowerCase().replaceAll("_", " ");
  const tone = ["active", "approved", "allow", "allowed", "pass", "healthy", "connected", "completed", "investigate"].includes(normalized) ? "good"
    : ["pending", "approval required", "insufficient data", "unknown", "draft", "claimed", "queued", "review"].includes(normalized) ? "warn"
    : ["deny", "denied", "no verified route", "rejected", "revoked", "expired", "failed", "fail", "blocked", "dismissed"].includes(normalized) ? "bad" : "neutral";
  return <span className="product-badge" data-tone={tone}>{normalized}</span>;
}

export function ProductEmpty({ mark, title, description, action }: { mark: string; title: string; description: string; action?: ReactNode }) {
  return <div className="product-empty"><span className="product-empty-mark" aria-hidden="true">{mark}</span><h3>{title}</h3><p>{description}</p>{action}</div>;
}
