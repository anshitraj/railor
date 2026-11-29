"use client";

import Link from "next/link";
import { useId, useState, type CSSProperties } from "react";
import { Button } from "@railor/ui";
import { ArrowRight, Check, Clock } from "lucide-react";
import { REVIEW_ACTIONS, useCommand, type ReviewAction } from "../control-forms";
import { ProviderLogo } from "../provider-logo";
import { Panel } from "./panel";
import styles from "./rules.module.css";

export interface QueueItem {
  id: string;
  decisionId: string;
  status: "pending" | "approved";
  amount: string;
  to: string;
  provider: { slug: string; name: string } | null;
  requestedBy: string | null;
  mine: boolean;
  /** "2 hr": how long ago it was asked for, and how long is left. */
  asked: string;
  left: string;
  urgent: boolean;
}

const CONFIRM: Record<ReviewAction, string> = { approve: "Confirm approval", reject: "Confirm rejection", revoke: "Confirm withdrawal" };

function ReviewCard({ item, canReview, index }: { item: QueueItem; canReview: boolean; index: number }) {
  const [action, setAction] = useState<ReviewAction | null>(null);
  const [comment, setComment] = useState("");
  const noteId = useId();
  const c = useCommand();
  const waiting = item.status === "pending";
  const choose = (next: ReviewAction) => { c.setError(""); setAction(action === next ? null : next); };
  return (
    <article className={styles.card} data-status={item.status} style={{ "--i": index } as CSSProperties}>
      <div className={styles.cardMain}>
        {item.provider ? <ProviderLogo slug={item.provider.slug} name={item.provider.name} size={44} /> : <span aria-hidden />}
        <div>
          <p className={styles.amount}>{item.amount}<span aria-hidden>→</span><span className="sr-only"> to </span>{item.to}</p>
          <p className={styles.meta}>
            {item.provider ? <>via <b>{item.provider.name}</b> · </> : null}
            asked by <b>{item.mine ? "you" : item.requestedBy ?? "a teammate"}</b> · {item.asked} ago
          </p>
        </div>
        <span className={styles.pill} data-tone={waiting ? (item.urgent ? "bad" : "warn") : "good"}>
          {waiting ? <Clock size={13} aria-hidden /> : <Check size={13} strokeWidth={3} aria-hidden />}
          {waiting ? `Expires in ${item.left}` : `Approved · send within ${item.left}`}
        </span>
      </div>
      <div className={styles.actions}>
        {canReview && waiting ? <>
          <Button type="button" size="sm" disabled={item.mine || c.pending} aria-expanded={action === "approve"} onClick={() => choose("approve")}>Approve</Button>
          <Button type="button" size="sm" variant="secondary" disabled={c.pending} aria-expanded={action === "reject"} onClick={() => choose("reject")}>Reject</Button>
        </> : null}
        {canReview && !waiting ? <Button type="button" size="sm" variant="secondary" disabled={c.pending} aria-expanded={action === "revoke"} onClick={() => choose("revoke")}>Withdraw approval</Button> : null}
        {waiting && item.mine ? <span className={styles.small}>You asked for this one, so a different owner or admin has to approve it.</span>
          : !canReview ? <span className={styles.small}>An owner or admin can review this.</span> : null}
        <Link href={`/app/decisions/${item.decisionId}`} className={styles.link}>See the full check<ArrowRight size={14} aria-hidden /></Link>
      </div>
      <Panel open={action !== null}>
        {action ? (
          <div className={styles.decide}>
            <label htmlFor={noteId}>Add a short note<textarea id={noteId} value={comment} onChange={(event) => setComment(event.target.value)} placeholder="Why are you doing this? Your team sees it in the record." /></label>
            <div className={styles.reasons}>
              {REVIEW_ACTIONS[action].notes.map((note) => <button key={note} type="button" className={styles.chip} aria-pressed={comment === note} onClick={() => setComment(note)}>{note}</button>)}
            </div>
            <div className={styles.decideActions}>
              <Button type="button" size="sm" variant={action === "approve" ? "primary" : action === "reject" ? "danger" : "secondary"} disabled={c.pending || !comment.trim()} onClick={() => c.run({ action: "approval", id: item.id, review: action, comment: comment.trim() })}>
                {c.pending ? "Saving…" : CONFIRM[action]}
              </Button>
              <Button type="button" size="sm" variant="ghost" disabled={c.pending} onClick={() => setAction(null)}>Cancel</Button>
            </div>
            {c.error ? <p role="alert" className={styles.error}>{c.error}</p> : null}
          </div>
        ) : null}
      </Panel>
    </article>
  );
}

export function ReviewQueue({ items, canReview }: { items: QueueItem[]; canReview: boolean }) {
  return <div className={styles.queue}>{items.map((item, index) => <ReviewCard key={item.id} item={item} canReview={canReview} index={index} />)}</div>;
}
