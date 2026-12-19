"use client";

import { offerFor, STARTER_CREDITS, type PlanCurrency } from "@railor/database/catalog";

import { useState, useTransition } from "react";
import {
  AlertCircle,
  BriefcaseBusiness,
  Building2,
  CalendarDays,
  Check,
  Code2,
  Ellipsis,
  Linkedin,
  MessagesSquare,
  Mic,
  Search,
  Terminal,
  Twitter,
  UserRound,
  Users,
  Youtube,
} from "lucide-react";
import type { ReferralSource } from "@railor/types";
import { ChoiceGrid, SmartPicker, StepFlow, Flag, type Choice, type PickerOption } from "@railor/ui";
import { completeOnboarding, saveStep, finishDeveloperSetup } from "../../app/welcome/actions";
import { NameConfirmation } from "./name-confirmation";
import { BusinessSetup, type SetupProgress } from "./business-setup";
import {
  PERSONAL_ONBOARDING_PLANS,
  type OnboardingPlanOption,
} from "../../lib/business-rules";
import { CurrencyLogo } from "../marketing/currency-logo";
import { OnboardingComplete, WorkspacePreview } from "./onboarding-feedback";
import styles from "./onboarding.module.css";

export interface OnboardingSeed {
  workspaceId?: string;
  startBusiness?: boolean;
  userEmail?: string;
  suggestedName?: string;
  isAdmin?: boolean;
  businessStatus?: string | null;
  companyName?: string;
  companyDomain?: string;
  teamSize?: string;
  hasBusiness?: boolean;
  legacyBusiness?: string;
  verification?: SetupProgress | null;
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

const ACCOUNT_TYPES = [
  { value: "personal", label: "Personal", hint: "Send money or compare rates", icon: <UserRound size={18} aria-hidden /> },
  { value: "freelancer", label: "Freelancer", hint: "Get paid by clients", icon: <BriefcaseBusiness size={18} aria-hidden /> },
  { value: "business", label: "Business", hint: "Verify your company domain", icon: <Building2 size={18} aria-hidden /> },
  { value: "developer", label: "Developer", hint: "Build with the Railor API", icon: <Code2 size={18} aria-hidden /> },
] satisfies Choice[];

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
  region = "USD",
  seed,
  countries,
  currencies,
}: {
  region?: PlanCurrency;
  seed: OnboardingSeed;
  countries: PickerOption[];
  currencies: PickerOption[];
}) {
  const [confirmName, setConfirmName] = useState(seed.suggestedName !== undefined);
  const [step, setStep] = useState(seed.startBusiness ? 1 : 0);
  const [accountType, setAccountType] = useState(seed.startBusiness ? "business"
    : seed.returnTo?.startsWith("/app/developers") ? "developer"
    : seed.building === "freelancer" ? "freelancer" : seed.collectReferral ? "" : "personal");
  const personalKind = accountType === "freelancer" ? "freelancer" : "personal";
  const [entityCountry, setEntityCountry] = useState<string[]>(
    seed.entityCountry ? [seed.entityCountry] : seed.detectedCountry ? [seed.detectedCountry] : [],
  );
  const [targets, setTargets] = useState(seed.targetCountries);
  const [settlement, setSettlement] = useState(seed.settlementCurrencies);

  const [referralSource, setReferral] = useState<ReferralSource | undefined>(seed.referralSource);
  const [selectedPlan, setSelectedPlan] = useState<OnboardingPlanOption["id"]>("free");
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

  const plans = PERSONAL_ONBOARDING_PLANS.map(plan => {
    const offer = plan.id === "free" ? null : offerFor(plan.id, region);
    return {
      ...plan, price: (region === "INR" ? "₹" : "$") + (offer?.amount ?? 0) / 100,
      features: [offer ? `${offer.credits} credits per paid month` : `${STARTER_CREDITS} signup credits`, ...plan.features],
    };
  });
  const activePlan = plans.find((p) => p.id === selectedPlan) ?? plans[0]!;
  const isPlanStep = step === 3;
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
        const baseReturn = planChoice !== "free" ? `/app/upgrade?plan=${planChoice}`
          : personalKind === "freelancer" && (!seed.returnTo || seed.returnTo === "/app/prices")
            ? "/app/prices?direction=receive" : seed.returnTo;
        const result = await completeOnboarding(personalAnswers(), baseReturn);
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

  const advance = async (skip = false) => {
    if (pending || !accountType) return;
    setError("");
    if (step === 0) {
      if (accountType === "business") {
        if (seed.hasBusiness) window.location.assign("/app/business");
        else setStep(1);
        return;
      }
      if (accountType === "developer") {
        startTransition(async () => {
          try {
            await finishDeveloperSetup();
            window.location.assign(seed.returnTo?.startsWith("/app/developers/") ? seed.returnTo : "/app/developers");
          } catch { setError("Couldn’t open developer tools. Try again."); }
        });
        return;
      }
      startTransition(async () => {
        try { await saveStep(1, { building: personalKind }); setStep(1); }
        catch { setError("Couldn’t save your profile. Please try again."); }
      });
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

  if (confirmName && seed.workspaceId) return (
    <NameConfirmation initial={seed.suggestedName ?? ""} workspaceId={seed.workspaceId} onContinue={() => setConfirmName(false)} />
  );
  if (completed) return <OnboardingComplete {...completed} />;

  if (accountType === "business" && step === 1) return (
    <BusinessSetup userEmail={seed.userEmail ?? ""} verification={seed.verification} existingName={seed.legacyBusiness}
      next={seed.returnTo !== "/app/prices" ? seed.returnTo : undefined}
      onBack={seed.startBusiness ? undefined : () => setStep(0)} />
  );
  const nameOf = (code: string) => countries.find((item) => item.value === code)?.label ?? code;
  const profileLabel = ACCOUNT_TYPES.find(choice => choice.value === accountType)?.label;
  const titles = ["What brings you to Railor?", "Where are you based?", "Where did you hear about us?", "Choose your Personal plan"];

  return (
    <section className={styles.shell} aria-label="Personalize your workspace">
      <div className={styles.columns}>
        <StepFlow className={`onboarding-screen ${styles.flow}`} step={step}
          total={accountType === "developer" ? 1 : accountType === "business" ? 1 : 4}
          title={titles[step]!}
          onBack={step && !pending ? () => { setError(""); setStep(step - 1); } : undefined}
          onNext={() => void advance()}
          onSkip={step === 2 && !pending ? () => void advance(true) : undefined}
          nextLabel={pending ? "Saving…" : accountType === "developer" ? "Open developer console"
            : isPlanStep ? activePlan.cta : "Continue"}
          nextDisabled={pending || !accountType || (step === 1 && !entityCountry.length) || (step === 2 && !referralSource)}
          skipLabel="Skip question">
          <fieldset disabled={pending} className="min-w-0">
            {step === 0 && <ChoiceGrid className="onboarding-choices" options={ACCOUNT_TYPES.map(option =>
              option.value === "business" && seed.hasBusiness ? { ...option, hint: "Open your Business workspace" } : option)}
              value={accountType ? [accountType] : []} columns={2} name="How you use Railor"
              onChange={([value]) => { setAccountType(value ?? ""); setError(""); }} />}
            {/* PERSONAL STEP 1: Country + Target markets */}
            {step === 1 ? (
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
            {step === 2 ? (
              <ChoiceGrid
                className="onboarding-choices"
                options={REFERRAL_OPTIONS}
                value={referralSource ? [referralSource] : []}
                onChange={([value]) => setReferral(REFERRAL_OPTIONS.find((source) => source.value === value)?.value)}
                columns={2}
                name="How did you hear about us"
              />
            ) : null}

            {/* FINAL STEP (Personal): Distinct Subscription Plans + Continue on Free */}
            {isPlanStep ? (
              <div className={styles.planWrap}>
                <div className={styles.planGrid} role="radiogroup" aria-label="Personal plans">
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

                {selectedPlan !== "free" ? (
                  <button
                    type="button"
                    className={styles.freeSkipLink}
                    onClick={() => finishPersonal("free")}
                  >
                    Continue on Free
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
          api={accountType === "developer"}
          planLabel={isPlanStep ? activePlan.name : undefined}
        />
      </div>
    </section>
  );
}
