import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { NameForm, settingsSection, SettingsView } from "./settings-sections";

vi.mock("../../../app/app/settings/actions", () => ({}));
vi.mock("../../toast", () => ({ toast: {} }));

describe("Settings navigation", () => {
  it.each([
    ["#connections", "developers"],
    ["#account", "profile"],
    ["#team", "team"],
    ["#dashboard", "dashboard"],
    ["#unknown", "profile"],
    ["", "profile"],
  ])("opens %s in the correct section", (hash, expected) => {
    expect(settingsSection(hash).id).toBe(expected);
  });

  it("starts on Profile, keeps the workspace draft hidden and defers integrations", () => {
    const html = renderToStaticMarkup(<SettingsView panels={{
      profile: "Profile panel", dashboard: "Workspace panel", team: "Team panel",
      notifications: "Alert channels", developers: "Developer panel", plan: "Plan panel",
    }} />);
    expect(html).toContain('href="#profile" aria-current="page"');
    expect(html).toContain("Profile panel");
    expect(html).toMatch(/<section[^>]*hidden[^>]*>Workspace panel/);
    expect(html).not.toContain("Alert channels");
    expect(html).not.toContain('href="#connections"');
    expect(html.match(/<option /g)).toHaveLength(6);
  });

  it.each([[false, "display-name", 80], [true, "workspace-name", 120]] as const)(
    "labels and limits the name field for workspace=%s", (workspace, id, limit) => {
      const html = renderToStaticMarkup(<NameForm initialName="Example" workspace={workspace} />);
      expect(html).toContain(`for="${id}"`);
      expect(html.toLowerCase()).toContain(`maxlength="${limit}"`);
      expect(html).toMatch(/<button[^>]*disabled/);
    },
  );
});
