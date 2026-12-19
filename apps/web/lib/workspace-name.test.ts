import { describe, expect, it } from "vitest";
import { isDefaultPersonalName, suggestedProfileName, workspaceDisplayName } from "./workspace-name";

describe("onboarding name suggestions", () => {
  it.each([
    ["arunraj5", "Arun Raj"], ["maya.sen+shopping2024", "Maya Sen"],
    ["25amy_lee09", "Amy Lee"], ["jo7lee", "Jo Lee"], ["MinaPatel123", "Mina Patel"],
    ["suraj", "Suraj"], ["1234", ""], ["élise.frank8", "Élise Frank"],
  ])("suggests a clean editable name for %s", (handle, expected) => {
    expect(suggestedProfileName({ email: handle + "@example.invalid" })).toBe(expected);
  });

  it("recognizes sign-in handles and preserves chosen capitalization", () => {
    const email = "marie.res6@example.invalid";
    expect(suggestedProfileName({ email, name: email })).toBe("Marie Res");
    expect(suggestedProfileName({ email, name: "marie.res6" })).toBe("Marie Res");
    expect(suggestedProfileName({ email: "mcdonald@example.invalid", name: "McDonald" })).toBe("McDonald");
  });

  it("prefers the signed-in profile and preserves intentional names", () => {
    const identity = { email: "arunraj5@example.invalid", name: "Arun de Silva" };
    expect(suggestedProfileName(identity)).toBe(identity.name);
    expect(workspaceDisplayName("Arunraj5", "owner", identity)).toBe(identity.name);
    expect(workspaceDisplayName("Arunraj5", "member", identity)).toBe("Arunraj5");
    expect(workspaceDisplayName("Studio 42", "owner", identity)).toBe("Studio 42");
    expect(isDefaultPersonalName("Studio 42", identity)).toBe(false);
    expect(isDefaultPersonalName("Arunraj5", identity)).toBe(true);
  });
});
