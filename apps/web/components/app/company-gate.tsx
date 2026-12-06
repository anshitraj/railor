"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Building2,
  Check,
  CheckCircle2,
  Clock,
  Globe,
  Loader2,
  Lock,
  Mail,
  Users,
} from "lucide-react";
import {
  DEFAULT_ADMIN_CONTACT_EMAIL,
  TEAM_SIZES,
  extractEmailDomain,
  isFreeEmailDomain,
  normalizeDomain,
  validateWorkEmail,
  type TeamSize,
} from "../../lib/business-rules";
import styles from "./company-gate.module.css";

const REFERRAL_CHOICES = [
  { value: "x", label: "X (Twitter)" },
  { value: "google_search", label: "Google Search" },
  { value: "ai_assistant", label: "AI Assistant" },
  { value: "linkedin", label: "LinkedIn" },
  { value: "friend_or_colleague", label: "Friend / Colleague" },
  { value: "youtube", label: "YouTube" },
  { value: "other", label: "Other" },
];

/**
 * Translucent Companies-Only gate shown whenever a Personal (or pending) user
 * opens a Company feature. Includes an inline translucent Business application
 * form with live DNS domain verification and 24-hour admin review status.
 */
export function CompanyGate({
  feature,
  contactEmail: initialContactEmail = DEFAULT_ADMIN_CONTACT_EMAIL,
}: {
  feature: string;
  next?: string;
  contactEmail?: string;
}) {
  const [view, setView] = useState<"locked" | "apply" | "submitted">("locked");
  const [contactEmail, setContactEmail] = useState(initialContactEmail);
  const [submittedInfo, setSubmittedInfo] = useState<{
    companyName: string;
    companyDomain: string;
    workEmail: string;
  } | null>(null);

  const [workEmail, setWorkEmail] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [companyDomain, setCompanyDomain] = useState("");
  const [teamSize, setTeamSize] = useState<TeamSize | "">("");
  const [referralSource, setReferralSource] = useState("google_search");
  const [note, setNote] = useState("");
  const [domainCheck, setDomainCheck] = useState<{
    status: "idle" | "checking" | "verified" | "invalid";
    domain?: string;
    message?: string;
  }>({ status: "idle" });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    fetch("/api/business/apply", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then(
        (
          data: {
            businessStatus?: string | null;
            contactEmail?: string;
            request?: { companyName: string; companyDomain: string; workEmail: string; status: string } | null;
          } | null,
        ) => {
          if (!active || !data) return;
          if (data.contactEmail) setContactEmail(data.contactEmail);
          if (data.businessStatus === "pending" && data.request) {
            setSubmittedInfo({
              companyName: data.request.companyName,
              companyDomain: data.request.companyDomain,
              workEmail: data.request.workEmail,
            });
            setView("submitted");
          }
        },
      )
      .catch(() => null);
    return () => {
      active = false;
    };
  }, []);

  async function verifyDomainNow(rawDomain = companyDomain, rawEmail = workEmail): Promise<boolean> {
    const normalized = normalizeDomain(rawDomain);
    if (!normalized) {
      setDomainCheck({ status: "invalid", message: "Enter a valid company domain like acme.com." });
      return false;
    }
    if (isFreeEmailDomain(normalized)) {
      setDomainCheck({ status: "invalid", message: "Public email providers aren’t accepted as a company domain." });
      return false;
    }
    setDomainCheck({ status: "checking", domain: normalized, message: `Checking DNS for ${normalized}…` });
    try {
      const response = await fetch("/api/business/verify-domain", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ domain: normalized, email: rawEmail.trim() || undefined }),
      });
      const body = (await response.json()) as { ok?: boolean; domain?: string; hasMx?: boolean; reason?: string };
      if (body.ok && body.domain) {
        setCompanyDomain(body.domain);
        setDomainCheck({
          status: "verified",
          domain: body.domain,
          message: body.hasMx ? `${body.domain} verified (DNS & MX active)` : `${body.domain} verified`,
        });
        return true;
      }
      setDomainCheck({ status: "invalid", message: body.reason ?? `Couldn’t verify ${normalized}.` });
      return false;
    } catch {
      setDomainCheck({ status: "invalid", message: "Could not verify domain right now. Try again." });
      return false;
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) return;
    setError("");

    const emailCheck = validateWorkEmail(workEmail, companyDomain);
    if (!emailCheck.ok) {
      setError(emailCheck.reason);
      return;
    }
    if (companyName.trim().length < 2) {
      setError("Enter your company name.");
      return;
    }
    if (!teamSize) {
      setError("Select your team size.");
      return;
    }

    if (domainCheck.status !== "verified" || domainCheck.domain !== normalizeDomain(companyDomain)) {
      const ok = await verifyDomainNow(companyDomain, emailCheck.email);
      if (!ok) return;
    }

    setSubmitting(true);
    try {
      const response = await fetch("/api/business/apply", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          workEmail: emailCheck.email,
          companyName: companyName.trim(),
          companyDomain: normalizeDomain(companyDomain) ?? companyDomain.trim(),
          teamSize,
          referralSource,
          note: note.trim() || null,
        }),
      });
      const body = (await response.json()) as {
        ok?: boolean;
        status?: string;
        companyName?: string;
        companyDomain?: string;
        workEmail?: string;
        contactEmail?: string;
        error?: string;
      };
      if (!response.ok || !body.ok) {
        setError(body.error ?? "We couldn’t submit your application. Check your email and domain.");
        return;
      }
      if (body.contactEmail) setContactEmail(body.contactEmail);
      setSubmittedInfo({
        companyName: body.companyName ?? companyName.trim(),
        companyDomain: body.companyDomain ?? companyDomain.trim(),
        workEmail: body.workEmail ?? emailCheck.email,
      });
      setView("submitted");
    } catch {
      setError("Could not reach the server. Try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className={styles.stage}>
      <section className={styles.card} aria-labelledby="company-gate-title">
        {view === "locked" ? (
          <>
            <span className={styles.badge}>
              <Lock size={12} aria-hidden />
              Companies only
            </span>
            <div className={styles.iconTile} aria-hidden>
              <Building2 size={24} />
            </div>
            <h1 id="company-gate-title" className={styles.title}>
              Sorry, you can’t view {feature.toLowerCase()}
            </h1>
            <p className={styles.lead}>
              This page is only available to approved <strong>Business</strong> accounts. Your Personal workspace includes live comparisons, saved corridors, rate alerts, and freelancer invoice routing.
            </p>
            <ul className={styles.perks}>
              <li>
                <Check size={15} aria-hidden />
                <span>Payment audit & bank-statement reconciliation</span>
              </li>
              <li>
                <Check size={15} aria-hidden />
                <span>Multi-employee Payroll pricing</span>
              </li>
              <li>
                <Check size={15} aria-hidden />
                <span>Company rules, rule checks & team approval controls</span>
              </li>
            </ul>
            <div className={styles.actions}>
              <button type="button" className={styles.primaryBtn} onClick={() => setView("apply")}>
                Apply for a Business account
                <ArrowRight size={15} aria-hidden />
              </button>
              <Link href="/app/prices" className={styles.ghostBtn}>
                Back to Personal tools
              </Link>
            </div>
          </>
        ) : null}

        {view === "apply" ? (
          <>
            <span className={styles.badge}>
              <Building2 size={12} aria-hidden />
              Apply for Business access
            </span>
            <h1 id="company-gate-title" className={styles.title}>
              Verify your company
            </h1>
            <p className={styles.lead}>
              Enter your company email and active website domain. Only approved businesses unlock company accounts.
            </p>

            <form className={styles.form} onSubmit={handleSubmit}>
              <div className={styles.grid2}>
                <div className={styles.field}>
                  <label htmlFor="gate-work-email">
                    <Mail size={13} aria-hidden /> Company email
                  </label>
                  <input
                    id="gate-work-email"
                    type="email"
                    required
                    value={workEmail}
                    onChange={(e) => {
                      const val = e.target.value;
                      setWorkEmail(val);
                      setError("");
                      const extracted = extractEmailDomain(val);
                      if (extracted && !isFreeEmailDomain(extracted) && !companyDomain.trim()) {
                        setCompanyDomain(extracted);
                        setDomainCheck({ status: "idle" });
                      }
                    }}
                    placeholder="you@company.com"
                  />
                </div>

                <div className={styles.field}>
                  <label htmlFor="gate-company-name">
                    <Building2 size={13} aria-hidden /> Company name
                  </label>
                  <input
                    id="gate-company-name"
                    type="text"
                    required
                    value={companyName}
                    onChange={(e) => {
                      setCompanyName(e.target.value);
                      setError("");
                    }}
                    placeholder="Acme Global Inc."
                  />
                </div>
              </div>

              <div className={styles.field}>
                <label htmlFor="gate-company-domain">
                  <Globe size={13} aria-hidden /> Company domain (verified via DNS)
                </label>
                <div className={styles.domainRow}>
                  <input
                    id="gate-company-domain"
                    type="text"
                    required
                    value={companyDomain}
                    onChange={(e) => {
                      setCompanyDomain(e.target.value);
                      setDomainCheck({ status: "idle" });
                      setError("");
                    }}
                    onBlur={() => {
                      if (companyDomain.trim().length >= 3 && domainCheck.status === "idle") {
                        void verifyDomainNow(companyDomain, workEmail);
                      }
                    }}
                    placeholder="acme.com"
                  />
                  <button
                    type="button"
                    className={styles.verifyBtn}
                    disabled={domainCheck.status === "checking" || companyDomain.trim().length < 3}
                    onClick={() => void verifyDomainNow(companyDomain, workEmail)}
                  >
                    {domainCheck.status === "checking" ? (
                      <>
                        <Loader2 size={13} className={styles.spin} /> Checking
                      </>
                    ) : domainCheck.status === "verified" ? (
                      <>
                        <CheckCircle2 size={13} /> Verified
                      </>
                    ) : (
                      "Verify domain"
                    )}
                  </button>
                </div>
                {domainCheck.message ? (
                  <p className={styles.statusMsg} data-status={domainCheck.status} role="status">
                    {domainCheck.status === "verified" ? (
                      <CheckCircle2 size={13} />
                    ) : domainCheck.status === "invalid" ? (
                      <AlertCircle size={13} />
                    ) : (
                      <Loader2 size={13} className={styles.spin} />
                    )}
                    <span>{domainCheck.message}</span>
                  </p>
                ) : null}
              </div>

              <div className={styles.field}>
                <span className={styles.fieldLabel}>
                  <Users size={13} aria-hidden /> Team size
                </span>
                <div className={styles.chipRow} role="radiogroup" aria-label="Team size">
                  {TEAM_SIZES.map((item) => (
                    <button
                      key={item.value}
                      type="button"
                      role="radio"
                      aria-checked={teamSize === item.value}
                      data-active={teamSize === item.value}
                      className={styles.chip}
                      onClick={() => setTeamSize(item.value)}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className={styles.grid2}>
                <div className={styles.field}>
                  <label htmlFor="gate-referral">Where did you hear about us?</label>
                  <select
                    id="gate-referral"
                    value={referralSource}
                    onChange={(e) => setReferralSource(e.target.value)}
                  >
                    {REFERRAL_CHOICES.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className={styles.field}>
                  <label htmlFor="gate-note">Anything to add? (optional)</label>
                  <input
                    id="gate-note"
                    type="text"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="Monthly volume, corridors, etc."
                  />
                </div>
              </div>

              {error ? (
                <div className={styles.errorBox} role="alert">
                  <AlertCircle size={15} aria-hidden />
                  <span>{error}</span>
                </div>
              ) : null}

              <div className={styles.actions}>
                <button type="submit" className={styles.primaryBtn} disabled={submitting}>
                  {submitting ? (
                    <>
                      <Loader2 size={15} className={styles.spin} /> Submitting request…
                    </>
                  ) : (
                    <>
                      Submit company request
                      <ArrowRight size={15} aria-hidden />
                    </>
                  )}
                </button>
                <button type="button" className={styles.ghostBtn} onClick={() => setView("locked")}>
                  <ArrowLeft size={14} aria-hidden /> Back
                </button>
              </div>
            </form>
          </>
        ) : null}

        {view === "submitted" ? (
          <>
            <span className={`${styles.badge} ${styles.badgePending}`}>
              <Clock size={12} aria-hidden />
              Request received · Under review
            </span>
            <div className={styles.iconTile} aria-hidden>
              <CheckCircle2 size={24} />
            </div>
            <h1 id="company-gate-title" className={styles.title}>
              Request received
            </h1>
            <p className={styles.lead}>
              {submittedInfo ? (
                <>
                  We’ve received your Business request for <strong>{submittedInfo.companyName}</strong> (
                  <strong>{submittedInfo.companyDomain}</strong> · {submittedInfo.workEmail}). Our admin team will review and approve it within <strong>24 hours</strong>.
                </>
              ) : (
                <>
                  Our admin team will review your company request within <strong>24 hours</strong>. Once approved, all Company tools unlock automatically.
                </>
              )}
            </p>
            <div className={styles.contactBox}>
              <Mail size={16} aria-hidden style={{ flexShrink: 0, marginTop: 2 }} />
              <span>
                If we don’t reply within 24 hours, please email us directly at{" "}
                <a href={`mailto:${contactEmail}?subject=${encodeURIComponent("Railor Business approval follow-up")}`}>
                  {contactEmail}
                </a>
                .
              </span>
            </div>
            <div className={styles.actions}>
              <Link href="/app/prices" className={styles.primaryBtn}>
                Back to Personal dashboard
                <ArrowRight size={15} aria-hidden />
              </Link>
            </div>
          </>
        ) : null}
      </section>
    </div>
  );
}
