import { createHash } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { isOperatorAccount, OPERATOR_FINGERPRINTS } from "./operators";

const allowed = [createHash("sha256").update("boss@example.test").digest("hex")];

describe("who may use /admin", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("lists exactly two accounts", () => {
    expect(OPERATOR_FINGERPRINTS).toHaveLength(2);
    expect(OPERATOR_FINGERPRINTS.every((value) => /^[0-9a-f]{64}$/.test(value))).toBe(true);
  });

  it("lets a listed address in, however it is typed, without the database flag", () => {
    vi.stubEnv("DATABASE_URL", "postgres://real");
    expect(isOperatorAccount({ email: " Boss@Example.Test ", isAdmin: false }, allowed)).toBe(true);
  });

  it("keeps everyone else out of a real database, even with the operator flag", () => {
    vi.stubEnv("DATABASE_URL", "postgres://real");
    expect(isOperatorAccount({ email: "other@example.test", isAdmin: true }, allowed)).toBe(false);
    expect(isOperatorAccount({ email: "boss@example.test.evil", isAdmin: true }, allowed)).toBe(false);
  });

  it("honours the flag only on a throwaway database that isn't on Vercel", () => {
    vi.stubEnv("DATABASE_URL", "");
    vi.stubEnv("VERCEL", "");
    expect(isOperatorAccount({ email: "test@browser.test", isAdmin: true }, allowed)).toBe(true);
    vi.stubEnv("VERCEL", "1");
    expect(isOperatorAccount({ email: "test@browser.test", isAdmin: true }, allowed)).toBe(false);
  });
});
