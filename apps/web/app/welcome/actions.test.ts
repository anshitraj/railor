import { beforeEach, describe, expect, it, vi } from "vitest";
import { SIGNUP_CREDIT_CENTS } from "@railor/database";

const mocks = vi.hoisted(() => ({ session: vi.fn(), save: vi.fn(), materialize: vi.fn(), redirect: vi.fn(), wallet: vi.fn() }));
vi.mock("../../lib/auth", () => ({ requireSession: mocks.session }));
vi.mock("../../lib/org", () => ({ saveOnboarding: mocks.save, materializeWorkspace: mocks.materialize }));
vi.mock("../../lib/wallet", () => ({ ensureWallet: mocks.wallet }));
vi.mock("next/navigation", () => ({ redirect: mocks.redirect }));
const actions = await import("./actions");
const answers = { building: "freelancer", entityCountry: "IN", targetCountries: ["AE"], interests: ["bank_payouts"] };

beforeEach(() => {
  vi.clearAllMocks();
  mocks.session.mockResolvedValue({ role: "owner", user: { id: "user-test" }, organization: { id: "org-test" } });
  mocks.save.mockResolvedValue(undefined); mocks.materialize.mockResolvedValue(1);
  mocks.wallet.mockResolvedValue({ signupCreditGranted: true, balanceCents: 1000 });
});

describe("onboarding completion", () => {
  it("returns the safe destination only after answers and workspace are saved", async () => {
    expect(await actions.completeOnboarding(answers, "/app/prices?from=USD&to=INR")).toMatchObject({ destination: "/app/prices?from=USD&to=INR" });
    expect(mocks.save).toHaveBeenCalledWith("org-test", expect.objectContaining(answers), 5);
    expect(mocks.materialize).toHaveBeenCalledWith("org-test", "user-test", expect.objectContaining(answers));
    expect(mocks.redirect).not.toHaveBeenCalled();
  });
  it("keeps completion destinations inside Railor", async () => {
    expect(await actions.completeOnboarding(answers, "https://outside.invalid")).toMatchObject({ destination: "/app/prices" });
  });
  it("does not report success when workspace creation fails", async () => {
    mocks.materialize.mockRejectedValueOnce(new Error("Storage unavailable"));
    await expect(actions.completeOnboarding(answers)).rejects.toThrow("Storage unavailable");
  });
  it("requires an authenticated workspace before saving", async () => {
    mocks.session.mockResolvedValue({ role: "owner", user: { id: "user-test" } });
    await expect(actions.completeOnboarding(answers)).rejects.toThrow("Workspace unavailable");
    expect(mocks.save).not.toHaveBeenCalled();
  });
  it("credits the signup amount the first time and says so", async () => {
    expect(await actions.completeOnboarding(answers)).toMatchObject({ creditCents: SIGNUP_CREDIT_CENTS });
    expect(mocks.wallet).toHaveBeenCalledWith("org-test", "user-test");
  });
  it("does not announce a credit when onboarding is redone", async () => {
    mocks.session.mockResolvedValue({ role: "owner", user: { id: "user-test" }, organization: { id: "org-test", onboardingCompletedAt: new Date() } });
    expect(await actions.completeOnboarding(answers)).toMatchObject({ creditCents: 0 });
    expect(mocks.wallet).not.toHaveBeenCalled();
  });
  it("finishes onboarding without a credit message when the wallet is unavailable", async () => {
    mocks.wallet.mockRejectedValueOnce(new Error("Wallet unavailable"));
    expect(await actions.completeOnboarding(answers)).toMatchObject({ creditCents: 0 });
  });
  it("preserves the redirect behavior for existing server callers", async () => {
    await actions.finishOnboarding(answers, "/app/developers");
    expect(mocks.materialize).toHaveBeenCalledOnce();
    expect(mocks.redirect).toHaveBeenCalledWith("/app/developers");
  });
  it("protects the active company profile and shared workspaces from personal setup", async () => {
    for (const [role, businessStatus] of [["owner", "approved"], ["viewer", "none"], [null, "none"]]) {
      mocks.session.mockResolvedValue({ role, user: { id: "user-test" }, organization: { id: "org-test", businessStatus } });
      await expect(actions.saveStep(1, { building: "personal" })).rejects.toThrow("Personal workspace");
    }
    expect(mocks.save).not.toHaveBeenCalled();
  });
  it("blocks Personal workspaces from escalating to a Business building via server action", async () => {
    mocks.session.mockResolvedValue({
      role: "owner", user: { id: "user-test", isAdmin: false },
      organization: { id: "org-test", building: "personal", businessStatus: "none" },
    });
    await expect(actions.completeOnboarding({ ...answers, building: "payments" })).rejects.toThrow(/Verify your company email/i);
    await expect(actions.saveStep(1, { building: "payments" })).rejects.toThrow(/Verify your company email/i);
    expect(mocks.save).not.toHaveBeenCalled();
  });
});
