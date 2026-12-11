"use client";

import { useActionState } from "react";
import { Check, Send } from "lucide-react";
import { CONTACT_TOPICS, type ContactTopic } from "../../../lib/contact";
import { sendContactMessage, type ContactState } from "./actions";
import styles from "./contact.module.css";

export function ContactForm({ topic, email, name }: { topic: ContactTopic; email: string; name: string }) {
  const [state, send, pending] = useActionState<ContactState, FormData>(async (previous, form) => {
    try {
      return await sendContactMessage(previous, form);
    } catch {
      return { sent: false, error: "We couldn’t send that. Try again." };
    }
  }, { sent: false });

  if (state.sent) {
    return (
      <p className={styles.sent} role="status">
        <Check size={18} aria-hidden />Message sent. We’ll reply by email.
      </p>
    );
  }

  return (
    // React clears a form after its action; keeping the values means an error doesn't lose the message.
    <form className={styles.form} action={send} onReset={(event) => event.preventDefault()}>
      <fieldset className={styles.topics}>
        <legend className={styles.label}>What is it about?</legend>
        {CONTACT_TOPICS.map((item) => (
          <label key={item.id} className={styles.topic}>
            <input className="sr-only" type="radio" name="topic" value={item.id} defaultChecked={item.id === topic} />
            <span>{item.label}</span>
          </label>
        ))}
      </fieldset>
      <div className={styles.pair}>
        <label className={styles.label}>
          Your email
          <input className={styles.input} type="email" name="email" required maxLength={200} defaultValue={email} autoComplete="email" />
        </label>
        <label className={styles.label}>
          Your name (optional)
          <input className={styles.input} type="text" name="name" maxLength={80} defaultValue={name} autoComplete="name" />
        </label>
      </div>
      <label className={styles.label}>
        Message
        <textarea className={styles.input} name="message" required minLength={10} maxLength={4000} rows={6} />
      </label>
      <input className={styles.trap} type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" />
      {state.error ? (
        <p className={styles.error} role="alert">
          {state.error}
          {state.fallback ? <> Email us at <a href={`mailto:${state.fallback}`}>{state.fallback}</a>.</> : null}
        </p>
      ) : null}
      <button type="submit" className={`${styles.send} press`} disabled={pending}>
        <Send size={16} aria-hidden />{pending ? "Sending…" : "Send message"}
      </button>
    </form>
  );
}
