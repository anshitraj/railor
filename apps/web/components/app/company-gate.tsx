"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Building2,
  Check,
  CheckCircle2,
  Globe,
  Loader2,
  Lock,
  Mail,
  PartyPopper,
  Users,
} from "lucide-react";
import {
  BUSINESS_ONBOARDING_PLANS,
  TEAM_SIZES,
  extractEmailDomain,
  isFreeEmailDomain,
  normalizeDomain,
  validateWorkEmail,
  type OnboardingPlanOption,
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
 * Translucent Companies-Only gate shown whenever a Personal user opens a
 * Company feature. Lets them verify their company email + live DNS domain right
 * inline and unlock Business access instantly (zero admin wait).
 */
export function CompanyGate({
  feature,
  next,
}: {
  feature: string;
  next?: string;
  contactEmail?: string;
}) {
  const router = useRouter();
  const [view, setView] = useState<"locked" | "apply" | "unlocked">("locked");
  const [workEmail, setWorkEmail] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [companyDomain, setCompanyDomain] = useState("");
  const [teamSize, setTeamSize] = useState<TeamSize | "">("");
  const [referralSource, setReferralSource] = useState("google_search");
  const [selectedPlan, setSelectedPlan] = useState<OnboardingPlanOption["id"]>("free");
  const [note, setNote] = useState("");
  const [otpPrompt, setOtpPrompt] = useState<{ workEmail: string; message: string } | null>(null);
  const [otpCode, setOtpCode] = useState("");
  const [unlockedInfo, setUnlockedInfo] = useState<{
    companyName: string;
    companyDomain: string;
    destination: string;
  } | null>(null);
  const [domainCheck, setDomainCheck] = useState<{
    status: "idle" | "checking" | "verified" | "invalid";
    domain?: string;
    message?: string;
  }>({ status: "idle" });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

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

  async function submitUpgrade(codeOverride?: string) {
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
          selectedPlan: selectedPlan === "plus" ? "pro" : selectedPlan,
          note: note.trim() || null,
          verificationCode: (codeOverride ?? otpCode).trim() || undefined,
          returnTo: next ?? "/app/audit",
        }),
      });
      const body = (await response.json()) as {
        ok?: boolean;
        status?: "verify_email" | "approved";
        companyName?: string;
        companyDomain?: string;
        workEmail?: string;
        destination?: string;
        message?: string;
        error?: string;
      };
      if (!response.ok || !body.ok) {
        setError(body.error ?? "We couldn’t verify your company details. Check your email and domain.");
        return;
      }
      if (body.status === "verify_email") {
        setOtpPrompt({
          workEmail: body.workEmail ?? emailCheck.email,
          message: body.message ?? `Enter the 6-digit code sent to ${emailCheck.email}.`,
        });
        return;
      }

      const destination = body.destination ?? next ?? "/app/audit";
      setOtpPrompt(null);
      setUnlockedInfo({
        companyName: body.companyName ?? companyName.trim(),
        companyDomain: body.companyDomain ?? companyDomain.trim(),
        destination,
      });
      setView("unlocked");
      router.refresh();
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
              This tool requires an <strong>approved business workspace</strong>. Verify your company email and domain to get access. You can continue on the free plan.
            </p>
            <ul className={styles.perks}>
              <li>
                <Check size={15} aria-hidden />
                <span>Provider directory and FX monitoring</span>
              </li>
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
                <span>Company rules, rule checks & team approvals</span>
              </li>
            </ul>
            <div className={styles.actions}>
              <button type="button" className={styles.primaryBtn} onClick={() => setView("apply")}>
                Upgrade to Business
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
              Instant Business upgrade
            </span>
            <h1 id="company-gate-title" className={styles.title}>
              Verify your company
            </h1>
            <p className={styles.lead}>
              Enter your company email and active domain — we check DNS live and unlock your Business workspace immediately.
            </p>

            <form
              className={styles.form}
              onSubmit={(e) => {
                e.preventDefault();
                void submitUpgrade();
              }}
            >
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
                      setOtpPrompt(null);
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

              <div className={styles.field}>
                <span className={styles.fieldLabel}>Business plan</span>
                <div className={styles.chipRow} role="radiogroup" aria-label="Business plan">
                  {BUSINESS_ONBOARDING_PLANS.map((plan) => (
                    <button
                      key={plan.id}
                      type="button"
                      role="radio"
                      aria-checked={selectedPlan === plan.id}
                      data-active={selectedPlan === plan.id}
                      className={styles.chip}
                      onClick={() => setSelectedPlan(plan.id)}
                    >
                      {plan.name} · {plan.price}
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

              {otpPrompt ? (
                <div className={styles.contactBox} style={{ flexDirection: "column", gap: 8 }}>
                  <span>{otpPrompt.message}</span>
                  <div className={styles.domainRow} style={{ width: "100%" }}>
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      value={otpCode}
                      onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                      placeholder="Enter 6-digit code"
                      aria-label="Work email verification code"
                      style={{
                        flex: 1,
                        padding: "9px 12px",
                        borderRadius: 10,
                        border: "1px solid rgba(255,255,255,0.2)",
                        background: "rgba(0,0,0,0.5)",
                        color: "#fff",
                      }}
                    />
                    <button
                      type="button"
                      className={styles.verifyBtn}
                      disabled={submitting}
                      onClick={() => void submitUpgrade("")}
                    >
                      Resend
                    </button>
                  </div>
                </div>
              ) : null}

              {error ? (
                <div className={styles.errorBox} role="alert">
                  <AlertCircle size={15} aria-hidden />
                  <span>{error}</span>
                </div>
              ) : null}

              <div className={styles.actions}>
                <button
                  type="submit"
                  className={styles.primaryBtn}
                  disabled={submitting || (Boolean(otpPrompt) && otpCode.trim().length < 6)}
                >
                  {submitting ? (
                    <>
                      <Loader2 size={15} className={styles.spin} /> Activating Business…
                    </>
                  ) : otpPrompt ? (
                    <>
                      Verify code & unlock
                      <ArrowRight size={15} aria-hidden />
                    </>
                  ) : selectedPlan === "free" ? (
                    <>
                      Unlock Business on Free
                      <ArrowRight size={15} aria-hidden />
                    </>
                  ) : (
                    <>
                      Unlock Business & upgrade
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

        {view === "unlocked" && unlockedInfo ? (
          <>
            <span className={`${styles.badge} ${styles.badgeApproved}`}>
              <PartyPopper size={12} aria-hidden />
              Business unlocked
            </span>
            <div className={styles.iconTile} aria-hidden>
              <PartyPopper size={26} />
            </div>
            <h1 id="company-gate-title" className={styles.title}>
              Welcome, {unlockedInfo.companyName}!
            </h1>
            <p className={styles.lead}>
              <strong>{unlockedInfo.companyDomain}</strong> is verified and all Company features are now unlocked on your workspace.
            </p>
            <div className={styles.actions}>
              <a href={unlockedInfo.destination} className={styles.primaryBtn}>
                {selectedPlan === "free" ? `Open ${feature}` : "Continue to upgrade plan"}
                <ArrowRight size={15} aria-hidden />
              </a>
            </div>
          </>
        ) : null}
      </section>
    </div>
  );
}
