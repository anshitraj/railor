"use client";

import { useEffect, useState, useTransition } from "react";
import {
  AlertCircle,
  BriefcaseBusiness,
  Building2,
  CalendarDays,
  Check,
  CheckCircle2,
  Code2,
  Ellipsis,
  Globe,
  Linkedin,
  Loader2,
  Mail,
  MessagesSquare,
  Mic,
  Search,
  ShieldCheck,
  Sparkles,
  Terminal,
  Twitter,
  UserRound,
  Users,
  Youtube,
} from "lucide-react";
import type { ReferralSource } from "@railor/types";
import { ChoiceGrid, SmartPicker, StepFlow, Flag, type Choice, type PickerOption } from "@railor/ui";
import { completeOnboarding, saveStep } from "../../app/welcome/actions";
import { AGENT_SETUP_PATH } from "../../lib/developer-setup";
import {
  BUSINESS_ONBOARDING_PLANS,
  PERSONAL_ONBOARDING_PLANS,
  TEAM_SIZES,
  extractEmailDomain,
  isFreeEmailDomain,
  normalizeDomain,
  validateWorkEmail,
  type OnboardingPlanOption,
  type TeamSize,
} from "../../lib/business-rules";
import { CurrencyLogo } from "../marketing/currency-logo";
import { OnboardingComplete, WorkspacePreview } from "./onboarding-feedback";
import styles from "./onboarding.module.css";

export interface OnboardingSeed {
  workspaceId?: string;
  userEmail?: string;
  isAdmin?: boolean;
  businessStatus?: string | null;
  companyName?: string;
  companyDomain?: string;
  teamSize?: string;
  contactEmail?: string;
  building?: string;
  entityCountry?: string;
  detectedCountry?: string;
  targetCountries: string[];
  settlementCurrencies: string[];
  interests: string[];
  collectReferral?: boolean;
  referralSource?: ReferralSource;
  assumptions?: string[];
  initialStep?: number;
  fromQuery?: string;
  returnTo?: string;
}

const ACCOUNT_TYPES: Choice[] = [
  {
    value: "personal",
    label: "Personal",
    hint: "Any email works. Live rate comparisons, saved corridors, alerts & freelancer invoice routing.",
    icon: <UserRound size={22} aria-hidden />,
  },
  {
    value: "business",
    label: "Business",
    hint: "Company email & active domain required. Instantly unlocks Payment Audit, Payroll, Company Rules & Team tools.",
    icon: <Building2 size={22} aria-hidden />,
  },
];

const PERSONAL_SUBTYPES: Choice[] = [
  { value: "personal", label: "Personal transfers", hint: "Send money abroad or compare personal FX rates", icon: <UserRound size={18} aria-hidden /> },
  { value: "freelancer", label: "Independent freelancer", hint: "Receive client payments & invoice routes", icon: <BriefcaseBusiness size={18} aria-hidden /> },
];

const REFERRAL_OPTIONS = [
  { value: "x", label: "X (Twitter)", icon: <Twitter size={18} aria-hidden /> },
  { value: "google_search", label: "Google Search", icon: <Search size={18} aria-hidden /> },
  { value: "ai_assistant", label: "AI assistant", hint: "ChatGPT, Claude, etc.", icon: <MessagesSquare size={18} aria-hidden /> },
  { value: "linkedin", label: "LinkedIn", icon: <Linkedin size={18} aria-hidden /> },
  { value: "friend_or_colleague", label: "Friend or colleague", icon: <Users size={18} aria-hidden /> },
  { value: "youtube", label: "YouTube", icon: <Youtube size={18} aria-hidden /> },
  { value: "podcast", label: "Podcast", icon: <Mic size={18} aria-hidden /> },
  { value: "coding_agent", label: "Coding agent", hint: "Codex, Cursor, etc.", icon: <Terminal size={18} aria-hidden /> },
  { value: "event", label: "At an event", icon: <CalendarDays size={18} aria-hidden /> },
  { value: "other", label: "Other", icon: <Ellipsis size={18} aria-hidden /> },
] satisfies Array<Choice & { value: ReferralSource }>;

export function OnboardingFlow({
  seed,
  countries,
  currencies,
}: {
  seed: OnboardingSeed;
  countries: PickerOption[];
  currencies: PickerOption[];
}) {
  const initialAccountType: "personal" | "business" | null =
    seed.building === "personal" || seed.building === "freelancer"
      ? "personal"
      : seed.businessStatus === "pending" || seed.businessStatus === "approved"
        ? "business"
        : null;

  const seedEmailDomain = seed.userEmail ? extractEmailDomain(seed.userEmail) : null;
  const seedIsWorkEmail = Boolean(seedEmailDomain && !isFreeEmailDomain(seedEmailDomain));

  const [step, setStep] = useState(0);
  const [accountType, setAccountType] = useState<"personal" | "business" | null>(initialAccountType);
  const [personalKind, setPersonalKind] = useState<"personal" | "freelancer">(
    seed.building === "freelancer" ? "freelancer" : "personal",
  );

  // Personal corridor preferences
  const [entityCountry, setEntityCountry] = useState<string[]>(
    seed.entityCountry ? [seed.entityCountry] : seed.detectedCountry ? [seed.detectedCountry] : [],
  );
  const [targets, setTargets] = useState(seed.targetCountries);
  const [settlement, setSettlement] = useState(seed.settlementCurrencies);

  // Business verification & company metadata
  const [workEmail, setWorkEmail] = useState(seedIsWorkEmail ? (seed.userEmail ?? "") : "");
  const [companyName, setCompanyName] = useState(seedIsWorkEmail ? (seed.companyName ?? "") : "");
  const [companyDomain, setCompanyDomain] = useState(
    seed.companyDomain ?? (seedIsWorkEmail && seedEmailDomain ? seedEmailDomain : ""),
  );
  const [teamSize, setTeamSize] = useState<TeamSize | "">((seed.teamSize as TeamSize) || "");
  const [domainState, setDomainState] = useState<{
    status: "idle" | "checking" | "verified" | "invalid";
    domain?: string;
    hasMx?: boolean;
    message?: string;
  }>({ status: "idle" });

  // Shared referral, plan selection & optional work-email 6-digit OTP when logged in with a personal email
  const [referralSource, setReferral] = useState<ReferralSource | undefined>(seed.referralSource);
  const [selectedPlan, setSelectedPlan] = useState<OnboardingPlanOption["id"]>("free");
  const [setupApi, setSetupApi] = useState(seed.returnTo === "/app/developers" || seed.returnTo === AGENT_SETUP_PATH);
  const [otpPrompt, setOtpPrompt] = useState<{ workEmail: string; message: string; planChoice: OnboardingPlanOption["id"] } | null>(null);
  const [otpCode, setOtpCode] = useState("");
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();

  // Terminal state (Party Popper!)
  const [completed, setCompleted] = useState<{
    destination: string;
    markets: string[];
    creditCents: number;
    accountType: "personal" | "business";
    planName: string;
  } | null>(null);

  const apiPreferenceKey = seed.workspaceId ? `railor:onboarding:${seed.workspaceId}:api` : null;
  useEffect(() => {
    if (!apiPreferenceKey) return;
    try {
      const saved = sessionStorage.getItem(apiPreferenceKey);
      if (saved !== null) setSetupApi(saved === "true");
    } catch {
      /* ignore */
    }
  }, [apiPreferenceKey]);

  const toggleApi = () => {
    const next = !setupApi;
    setSetupApi(next);
    if (apiPreferenceKey) {
      try {
        sessionStorage.setItem(apiPreferenceKey, String(next));
      } catch {
        /* ignore */
      }
    }
  };

  const isBusiness = accountType === "business";
  const plans = isBusiness ? BUSINESS_ONBOARDING_PLANS : PERSONAL_ONBOARDING_PLANS;
  const activePlan = plans.find((p) => p.id === selectedPlan) ?? plans[0]!;
  // Personal: 0 (Account type) -> 1 (Country & markets) -> 2 (Referral) -> 3 (Personal Plans)
  // Business: 0 (Account type) -> 1 (Company email, name, domain DNS check, team size & referral) -> 2 (Business Plans)
  const lastStep = isBusiness ? 2 : 3;

  const quickCountries = countries.filter((item) =>
    [seed.detectedCountry, "IN", "US", "GB", "AE", "SG", "DE"].includes(item.value),
  );
  const choices = (items: PickerOption[]): Choice[] =>
    items.map((item) => ({
      value: item.value,
      label: item.label,
      hint: item.value,
      icon: <Flag code={item.value} size={20} />,
    }));

  async function verifyDomainNow(rawDomain = companyDomain, rawEmail = workEmail): Promise<boolean> {
    const normalized = normalizeDomain(rawDomain);
    if (!normalized) {
      setDomainState({ status: "invalid", message: "Enter a valid company domain (e.g. acme.com)." });
      return false;
    }
    if (isFreeEmailDomain(normalized)) {
      setDomainState({ status: "invalid", message: "Use your company’s own domain, not a free email provider." });
      return false;
    }
    setDomainState({ status: "checking", domain: normalized, message: `Checking DNS for ${normalized}…` });
    try {
      const response = await fetch("/api/business/verify-domain", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ domain: normalized, email: rawEmail.trim() || undefined }),
      });
      const body = (await response.json()) as { ok?: boolean; domain?: string; hasMx?: boolean; reason?: string };
      if (body.ok && body.domain) {
        setCompanyDomain(body.domain);
        setDomainState({
          status: "verified",
          domain: body.domain,
          hasMx: body.hasMx,
          message: body.hasMx ? `${body.domain} verified (active DNS & mail records)` : `${body.domain} verified (active DNS)`,
        });
        return true;
      }
      setDomainState({ status: "invalid", message: body.reason ?? `Couldn’t verify ${normalized}.` });
      return false;
    } catch {
      setDomainState({ status: "invalid", message: "Could not reach domain verifier. Try again." });
      return false;
    }
  }

  function handleWorkEmailChange(nextEmail: string) {
    setWorkEmail(nextEmail);
    setError("");
    const extracted = extractEmailDomain(nextEmail);
    if (extracted && !isFreeEmailDomain(extracted) && !companyDomain.trim()) {
      setCompanyDomain(extracted);
      setDomainState({ status: "idle" });
    }
  }

  function handleDomainChange(nextDomain: string) {
    setCompanyDomain(nextDomain);
    setDomainState({ status: "idle" });
    setError("");
  }

  const businessStep1Ready = Boolean(
    workEmail.trim() &&
      companyName.trim().length >= 2 &&
      companyDomain.trim().length >= 3 &&
      teamSize &&
      referralSource,
  );

  const canContinue =
    step === 0
      ? Boolean(accountType)
      : isBusiness
        ? step === 1
          ? businessStep1Ready && domainState.status !== "checking"
          : true
        : step === 1
          ? entityCountry.length > 0
          : step === 2
            ? Boolean(referralSource)
            : true;

  const personalAnswers = () => ({
    building: personalKind,
    entityCountry: entityCountry[0],
    targetCountries: targets,
    settlementCurrencies: settlement,
    interests: ["bank_payouts"],
    assumptions: seed.assumptions ?? [],
    referralSource: referralSource ?? undefined,
  });

  const finishPersonal = (planChoice: OnboardingPlanOption["id"]) => {
    if (pending) return;
    setError("");
    setSelectedPlan(planChoice);
    startTransition(async () => {
      try {
        const baseReturn =
          planChoice !== "free"
            ? `/app/wallet?plan=${planChoice}`
            : setupApi && (!seed.returnTo || seed.returnTo === "/app" || seed.returnTo === "/app/prices" || seed.returnTo === "/app/developers")
              ? AGENT_SETUP_PATH
              : seed.returnTo;
        const result = await completeOnboarding(personalAnswers(), baseReturn);
        if (apiPreferenceKey) {
          try {
            sessionStorage.removeItem(apiPreferenceKey);
          } catch {
            /* ignore */
          }
        }
        const chosenPlanObj = PERSONAL_ONBOARDING_PLANS.find((p) => p.id === planChoice) ?? PERSONAL_ONBOARDING_PLANS[0]!;
        setCompleted({
          destination: result.destination,
          markets: targets,
          creditCents: result.creditCents,
          accountType: "personal",
          planName: chosenPlanObj.name,
        });
      } catch (cause) {
        if (cause && typeof cause === "object" && "digest" in cause && String(cause.digest).startsWith("NEXT_REDIRECT")) {
          throw cause;
        }
        setError("We couldn’t save your workspace. Please try again.");
      }
    });
  };

  const finishBusiness = (planChoice: OnboardingPlanOption["id"], verificationCode?: string) => {
    if (pending) return;
    setError("");
    setSelectedPlan(planChoice);

    const emailCheck = validateWorkEmail(workEmail, companyDomain);
    if (!emailCheck.ok) {
      setError(emailCheck.reason);
      setStep(1);
      return;
    }

    startTransition(async () => {
      try {
        const response = await fetch("/api/business/apply", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            workEmail: emailCheck.email,
            companyName: companyName.trim(),
            companyDomain: normalizeDomain(companyDomain) ?? companyDomain.trim(),
            teamSize: teamSize || "1-5",
            referralSource: referralSource ?? null,
            selectedPlan: planChoice === "plus" ? "pro" : planChoice,
            verificationCode: verificationCode?.trim() || undefined,
            returnTo: seed.returnTo ?? "/app/prices",
          }),
        });
        const body = (await response.json()) as {
          ok?: boolean;
          status?: "verify_email" | "approved";
          destination?: string;
          creditCents?: number;
          workEmail?: string;
          message?: string;
          error?: string;
          field?: string;
        };

        if (!response.ok || !body.ok) {
          setError(body.error ?? "We couldn’t verify your company details. Check your email and domain.");
          if (body.field === "companyDomain" || body.field === "workEmail") {
            setOtpPrompt(null);
            setStep(1);
          }
          return;
        }

        if (body.status === "verify_email") {
          setOtpPrompt({
            workEmail: body.workEmail ?? emailCheck.email,
            message: body.message ?? `Enter the 6-digit code sent to ${emailCheck.email} to confirm ownership.`,
            planChoice,
          });
          return;
        }

        // Instant Business activation — materialize corridors & trigger Party Popper!
        const baseReturn = body.destination ?? (planChoice !== "free" ? `/app/wallet?plan=${planChoice}` : seed.returnTo ?? "/app/prices");
        const result = await completeOnboarding(
          {
            building: "payments",
            entityCountry: entityCountry[0] ?? seed.detectedCountry,
            targetCountries: targets,
            settlementCurrencies: settlement,
            interests: ["bank_payouts"],
            assumptions: [],
            referralSource: referralSource ?? undefined,
          },
          baseReturn,
        ).catch(() => ({ destination: baseReturn, creditCents: body.creditCents ?? 0 }));

        const chosenPlanObj = BUSINESS_ONBOARDING_PLANS.find((p) => p.id === planChoice) ?? BUSINESS_ONBOARDING_PLANS[0]!;
        setOtpPrompt(null);
        setCompleted({
          destination: result.destination,
          markets: targets,
          creditCents: result.creditCents || (body.creditCents ?? 0),
          accountType: "business",
          planName: chosenPlanObj.name,
        });
      } catch (cause) {
        if (cause && typeof cause === "object" && "digest" in cause && String(cause.digest).startsWith("NEXT_REDIRECT")) {
          throw cause;
        }
        setError("We couldn’t create your Business workspace. Please try again.");
      }
    });
  };

  const advance = async (skip = false) => {
    if (pending) return;
    setError("");

    if (step === 0) {
      if (!accountType) return;
      setSelectedPlan("free");
      if (accountType === "personal") {
        startTransition(async () => {
          await saveStep(1, { building: personalKind }).catch(() => null);
          setStep(1);
        });
      } else {
        setStep(1);
      }
      return;
    }

    if (isBusiness) {
      if (step === 1) {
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
        if (domainState.status !== "verified" || domainState.domain !== normalizeDomain(companyDomain)) {
          const ok = await verifyDomainNow(companyDomain, emailCheck.email);
          if (!ok) return;
        }
        setStep(2);
        return;
      }
      if (step === 2) {
        if (otpPrompt) {
          finishBusiness(otpPrompt.planChoice, otpCode);
        } else {
          finishBusiness(selectedPlan);
        }
      }
      return;
    }

    // Personal branch
    if (step === 1) {
      startTransition(async () => {
        await saveStep(2, personalAnswers()).catch(() => null);
        setStep(2);
      });
      return;
    }
    if (step === 2) {
      if (skip) setReferral(undefined);
      startTransition(async () => {
        await saveStep(3, { ...personalAnswers(), referralSource: skip ? null : referralSource }).catch(() => null);
        setStep(3);
      });
      return;
    }
    if (step === 3) {
      finishPersonal(selectedPlan);
    }
  };

  if (completed) return <OnboardingComplete {...completed} />;

  const titleAndSub: [string, string] =
    step === 0
      ? ["Are you Business or Personal?", "Choose how you’ll use Railor. Business accounts unlock all company tools instantly after domain verification."]
      : isBusiness
        ? step === 1
          ? ["Tell us about your company", "Use your company email and active domain so we can verify your business instantly and prevent spam."]
          : ["Choose your Business plan", "Continue on Free right away, or upgrade anytime to unlock higher limits and team volume."]
        : step === 1
          ? ["Where are you based & sending?", "Your country and target markets let us show providers you can actually use."]
          : step === 2
            ? ["Where did you hear about us?", "Pick the option that best describes how you found Railor."]
            : ["Choose your Personal plan", "Every plan includes unlimited live price comparisons. Continue on Free or upgrade for smart alerts."];

  const nameOf = (code: string) => countries.find((item) => item.value === code)?.label ?? code;
  const profileLabel =
    accountType === "business"
      ? "Business"
      : accountType === "personal"
        ? personalKind === "freelancer"
          ? "Personal · Freelancer"
          : "Personal"
        : undefined;

  const isPlanStep = step === lastStep;

  return (
    <section className={styles.shell} aria-label="Personalize your workspace">
      <div className={styles.columns}>
        <StepFlow
          className={`onboarding-screen ${styles.flow}`}
          step={step}
          total={lastStep + 1}
          title={titleAndSub[0]}
          subtitle={titleAndSub[1]}
          onBack={
            step > 0 && !pending
              ? () => {
                  setError("");
                  setStep(step - 1);
                }
              : undefined
          }
          onNext={() => void advance()}
          onSkip={!isBusiness && step === 2 && !pending ? () => void advance(true) : undefined}
          nextLabel={
            pending
              ? isBusiness
                ? "Creating Business workspace…"
                : "Creating workspace…"
              : isPlanStep
                ? otpPrompt
                  ? "Verify code & create workspace"
                  : selectedPlan === "free"
                    ? "Continue on Free"
                    : `Continue with ${activePlan.name}`
                : "Continue"
          }
          nextDisabled={pending || !canContinue || (Boolean(otpPrompt) && otpCode.trim().length < 6)}
          skipLabel="Skip question"
          footnote={
            step === 0
              ? "Personal accounts work with any email. Business accounts verify your company email & domain instantly."
              : isBusiness && step === 1
                ? "Your Business workspace activates immediately once your domain passes DNS verification."
                : isPlanStep
                  ? "No credit card required to continue on Free. Pay anytime to unlock higher limits."
                  : "Your answers save automatically."
          }
        >
          <fieldset disabled={pending} className="min-w-0">
            {/* STEP 0: Business vs Personal */}
            {step === 0 ? (
              <div className="space-y-5">
                <ChoiceGrid
                  className="onboarding-choices"
                  options={ACCOUNT_TYPES}
                  value={accountType ? [accountType] : []}
                  onChange={([val]) => {
                    const next = val === "business" ? "business" : "personal";
                    setAccountType(next);
                    setError("");
                  }}
                  columns={2}
                  name="Account type"
                />

                {accountType === "personal" ? (
                  <div className="railor-step-in space-y-3">
                    <h2 className="text-sm font-semibold">How will you use your Personal account?</h2>
                    <ChoiceGrid
                      className="onboarding-choices"
                      options={PERSONAL_SUBTYPES}
                      value={[personalKind]}
                      onChange={([val]) => setPersonalKind(val === "freelancer" ? "freelancer" : "personal")}
                      columns={2}
                      name="Personal subtype"
                    />
                  </div>
                ) : null}

                {accountType === "business" ? (
                  <div className={styles.businessNotice}>
                    <ShieldCheck size={18} aria-hidden />
                    <div>
                      <strong>Instant company verification</strong>
                      <p>
                        Enter your work email and active company domain in the next step — we verify DNS automatically and unlock your Business workspace right away.
                      </p>
                    </div>
                  </div>
                ) : null}

                <button
                  type="button"
                  role="checkbox"
                  aria-checked={setupApi}
                  onClick={toggleApi}
                  className={styles.apiChoice}
                >
                  <Code2 size={21} aria-hidden />
                  <span>
                    <strong>Set up the API or an AI agent</strong>
                    <small>Compare and explore routes from your own tools.</small>
                  </span>
                  <i aria-hidden>{setupApi && <Check size={12} />}</i>
                </button>
              </div>
            ) : null}

            {/* BUSINESS STEP 1: Company email + name + domain DNS check + team size + referral */}
            {isBusiness && step === 1 ? (
              <div className={styles.bizForm}>
                <div className={styles.bizGrid}>
                  <label className={styles.field}>
                    <span>
                      <Mail size={14} aria-hidden /> Company email <em>*</em>
                    </span>
                    <input
                      type="email"
                      value={workEmail}
                      onChange={(e) => handleWorkEmailChange(e.target.value)}
                      placeholder="you@company.com"
                      autoComplete="email"
                      required
                    />
                    <small>Work email only — Gmail, Outlook, Yahoo & disposable addresses aren’t accepted.</small>
                  </label>

                  <label className={styles.field}>
                    <span>
                      <Building2 size={14} aria-hidden /> Company name <em>*</em>
                    </span>
                    <input
                      type="text"
                      value={companyName}
                      onChange={(e) => {
                        setCompanyName(e.target.value);
                        setError("");
                      }}
                      placeholder="Acme Global Inc."
                      autoComplete="organization"
                      required
                    />
                  </label>
                </div>

                <div className={styles.field}>
                  <span>
                    <Globe size={14} aria-hidden /> Company website domain <em>*</em>
                  </span>
                  <div className={styles.domainRow}>
                    <input
                      type="text"
                      value={companyDomain}
                      onChange={(e) => handleDomainChange(e.target.value)}
                      onBlur={() => {
                        if (companyDomain.trim().length >= 3 && domainState.status === "idle") {
                          void verifyDomainNow(companyDomain, workEmail);
                        }
                      }}
                      placeholder="acme.com"
                      aria-label="Company website domain"
                      required
                    />
                    <button
                      type="button"
                      className={styles.verifyBtn}
                      disabled={domainState.status === "checking" || companyDomain.trim().length < 3}
                      onClick={() => void verifyDomainNow(companyDomain, workEmail)}
                    >
                      {domainState.status === "checking" ? (
                        <>
                          <Loader2 size={14} className={styles.spin} /> Checking…
                        </>
                      ) : domainState.status === "verified" ? (
                        <>
                          <CheckCircle2 size={14} /> Verified
                        </>
                      ) : (
                        "Verify domain"
                      )}
                    </button>
                  </div>
                  {domainState.message ? (
                    <p className={styles.domainStatus} data-status={domainState.status} role="status">
                      {domainState.status === "verified" ? (
                        <CheckCircle2 size={14} aria-hidden />
                      ) : domainState.status === "invalid" ? (
                        <AlertCircle size={14} aria-hidden />
                      ) : (
                        <Loader2 size={14} className={styles.spin} aria-hidden />
                      )}
                      <span>{domainState.message}</span>
                    </p>
                  ) : (
                    <small>We check live DNS records to confirm your domain is active and stop spam.</small>
                  )}
                </div>

                <div className={styles.field}>
                  <span>
                    <Users size={14} aria-hidden /> Team size <em>*</em>
                  </span>
                  <div className={styles.chipRow} role="radiogroup" aria-label="Team size">
                    {TEAM_SIZES.map((option) => (
                      <button
                        key={option.value}
                        type="button"
                        role="radio"
                        aria-checked={teamSize === option.value}
                        data-active={teamSize === option.value}
                        className={styles.chipBtn}
                        onClick={() => setTeamSize(option.value)}
                      >
                        <strong>{option.label}</strong>
                        <small>{option.hint}</small>
                      </button>
                    ))}
                  </div>
                </div>

                <div className={styles.field}>
                  <span>
                    <Sparkles size={14} aria-hidden /> Where did you hear about us? <em>*</em>
                  </span>
                  <div className={styles.referralGrid} role="radiogroup" aria-label="Where did you hear about us">
                    {REFERRAL_OPTIONS.map((option) => (
                      <button
                        key={option.value}
                        type="button"
                        role="radio"
                        aria-checked={referralSource === option.value}
                        data-active={referralSource === option.value}
                        className={styles.refChip}
                        onClick={() => setReferral(option.value)}
                      >
                        {option.icon}
                        <span>{option.label}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            ) : null}

            {/* PERSONAL STEP 1: Country + Target markets */}
            {!isBusiness && step === 1 ? (
              <div className="space-y-5">
                <ChoiceGrid
                  className="onboarding-choices onboarding-quick"
                  options={choices(quickCountries)}
                  value={entityCountry}
                  onChange={setEntityCountry}
                  name="Common home countries"
                />
                <SmartPicker
                  suggestionCount={0}
                  label="Home country"
                  options={countries}
                  value={entityCountry}
                  onChange={setEntityCountry}
                  detected={seed.detectedCountry}
                  placeholder="Search all countries"
                />
                <SmartPicker
                  suggestionCount={0}
                  label="Countries you send to or receive from (optional)"
                  options={countries}
                  value={targets}
                  onChange={setTargets}
                  multiple
                  placeholder="Search target countries"
                />
                <details className="rounded-xl border border-[var(--color-line)] p-4 text-sm">
                  <summary className="cursor-pointer font-medium">Preferred currencies · optional</summary>
                  <div className="mt-4">
                    <SmartPicker
                      suggestionCount={0}
                      label="Currencies"
                      options={currencies}
                      value={settlement}
                      onChange={setSettlement}
                      multiple
                      placeholder="Choose currencies"
                      renderMark={(option) => <CurrencyLogo symbol={option.value} size={20} />}
                    />
                  </div>
                </details>
              </div>
            ) : null}

            {/* PERSONAL STEP 2: Where did you hear about us? */}
            {!isBusiness && step === 2 ? (
              <ChoiceGrid
                className="onboarding-choices"
                options={REFERRAL_OPTIONS}
                value={referralSource ? [referralSource] : []}
                onChange={([value]) => setReferral(REFERRAL_OPTIONS.find((source) => source.value === value)?.value)}
                columns={2}
                name="How did you hear about us"
              />
            ) : null}

            {/* FINAL STEP (Personal Step 3 / Business Step 2): Distinct Subscription Plans + Continue on Free */}
            {isPlanStep ? (
              <div className={styles.planWrap}>
                <div className={styles.planGrid} role="radiogroup" aria-label={isBusiness ? "Business plans" : "Personal plans"}>
                  {plans.map((plan) => {
                    const active = selectedPlan === plan.id;
                    return (
                      <button
                        key={plan.id}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        data-active={active}
                        className={styles.planCard}
                        onClick={() => setSelectedPlan(plan.id)}
                      >
                        <div className={styles.planTop}>
                          <span className={styles.planName}>{plan.name}</span>
                          {plan.badge ? <span className={styles.planBadge}>{plan.badge}</span> : null}
                        </div>
                        <div className={styles.planPrice}>
                          <strong>{plan.price}</strong>
                          <span>{plan.cadence}</span>
                        </div>
                        <p className={styles.planTagline}>{plan.tagline}</p>
                        <ul className={styles.planList}>
                          {plan.features.map((feat) => (
                            <li key={feat}>
                              <Check size={14} aria-hidden />
                              <span>{feat}</span>
                            </li>
                          ))}
                        </ul>
                        <span className={styles.planSelectPill}>{active ? "Selected" : plan.cta}</span>
                      </button>
                    );
                  })}
                </div>

                {otpPrompt ? (
                  <div className={styles.businessNotice}>
                    <Mail size={18} aria-hidden />
                    <div className="flex-1 space-y-2">
                      <strong>Confirm {otpPrompt.workEmail}</strong>
                      <p>{otpPrompt.message}</p>
                      <div className={styles.domainRow}>
                        <input
                          type="text"
                          inputMode="numeric"
                          maxLength={6}
                          value={otpCode}
                          onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                          placeholder="6-digit code"
                          aria-label="Work email verification code"
                        />
                        <button
                          type="button"
                          className={styles.verifyBtn}
                          disabled={pending}
                          onClick={() => finishBusiness(otpPrompt.planChoice)}
                        >
                          Resend
                        </button>
                      </div>
                    </div>
                  </div>
                ) : null}

                {selectedPlan !== "free" && !otpPrompt ? (
                  <button
                    type="button"
                    className={styles.freeSkipLink}
                    onClick={() => (isBusiness ? finishBusiness("free") : finishPersonal("free"))}
                  >
                    Or continue on Free right now →
                  </button>
                ) : null}
              </div>
            ) : null}
          </fieldset>

          {error ? (
            <p role="alert" className={styles.errorBanner}>
              <AlertCircle size={15} aria-hidden />
              <span>{error}</span>
            </p>
          ) : null}
        </StepFlow>

        <WorkspacePreview
          step={step}
          profile={profileLabel}
          country={entityCountry[0] ? { code: entityCountry[0], name: nameOf(entityCountry[0]) } : undefined}
          targets={targets.map((code) => ({ code, name: nameOf(code) }))}
          api={setupApi}
          companyName={isBusiness ? companyName : undefined}
          companyDomain={isBusiness ? companyDomain : undefined}
          domainVerified={domainState.status === "verified"}
          teamSize={isBusiness ? teamSize || undefined : undefined}
          planLabel={isPlanStep ? activePlan.name : undefined}
        />
      </div>
    </section>
  );
}
