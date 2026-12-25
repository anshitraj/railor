import { afterEach, describe, expect, it, vi } from "vitest";
import { readSessionToken, sessionCookieName, sessionLookupKeys, storedSessionToken } from "./session-cookie";

afterEach(() => vi.unstubAllEnvs());
const jar = (values: Record<string, string>) => ({ get: (name: string) => name in values ? { value: values[name]! } : undefined });

describe("sign-in cookie", () => {
  it("is locked to one host in production and works over plain HTTP in development", () => {
    vi.stubEnv("NODE_ENV", "production");
    expect(sessionCookieName()).toBe("__Host-railor_session");
    vi.stubEnv("NODE_ENV", "development");
    expect(sessionCookieName()).toBe("railor_session");
  });

  it("keeps earlier sign-ins working, but never prefers the shared cookie", () => {
    vi.stubEnv("NODE_ENV", "production");
    expect(readSessionToken(jar({ railor_session: "old" }))).toBe("old");
    expect(readSessionToken(jar({ railor_session: "old", "__Host-railor_session": "new" }))).toBe("new");
    expect(readSessionToken(jar({}))).toBeUndefined();
  });

  it("stores a hash, and a stolen hash is no use as a cookie", () => {
    const stored = storedSessionToken("secret-token");
    expect(stored).toMatch(/^sha256:[0-9a-f]{64}$/);
    expect(sessionLookupKeys("secret-token")).toEqual([stored, "secret-token"]);
    expect(sessionLookupKeys(stored)).toEqual([]);
  });
});
