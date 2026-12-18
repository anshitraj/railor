import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { NameForm, settingsSection, SettingsView } from "./settings-sections";

vi.mock("../../../app/app/settings/actions", () => ({}));
vi.mock("../../toast", () => ({ toast: {} }));

describe("Settings navigation", () => {
  it.each([
    ["#connections", "developers"],
    ["#account", "profile"],
    ["#team", "dashboard"],
    ["#notifications", "alerts"],
    ["#plan", "billing"],
    ["#history", "transactions"],
    ["#dashboard", "dashboard"],
    ["#unknown", "profile"],
    ["", "profile"],
  ])("opens %s in the correct section", (hash, expected) => {
    expect(settingsSection(hash).id).toBe(expected);
  });

  it("starts on Profile, keeps the workspace draft hidden and defers integrations", () => {
    const html = renderToStaticMarkup(<SettingsView panels={{
      profile: "Profile panel", dashboard: "Workspace panel", transactions: "Activity",
      alerts: "Alert channels", developers: "Developer panel", billing: "Plan panel",
    }} />);
    expect(html).toContain('href="#profile" aria-current="page"');
    expect(html).toContain("Profile panel");
    expect(html).toMatch(/<section[^>]*hidden[^>]*>Workspace panel/);
    expect(html).not.toContain("Alert channels");
    expect(html).not.toContain('href="#connections"');
    expect(html).not.toMatch(/invite|#team|team members/i);
    for (const id of ["alerts", "billing", "transactions"]) expect(html).toContain('href="#' + id + '"');
    expect(html.match(/<option /g)).toHaveLength(6);
  });

  it("keeps workspace edits out of read-only accounts", () => {
    const html = renderToStaticMarkup(<NameForm initialName="Example" workspace readOnly />);
    expect(html).toContain("Example");
    expect(html).not.toMatch(/button|input/);
  });

  it("offers editing only on demand", () => {
    const html = renderToStaticMarkup(<NameForm initialName="Example" />);
    expect(html).toContain('aria-label="Edit display name"');
    expect(html).not.toContain("Save changes");
  });
});
