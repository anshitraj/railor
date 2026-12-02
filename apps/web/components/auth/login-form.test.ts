import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/link", () => ({ default: "a" }));
vi.mock("@railor/ui", () => ({ Button: "button", TechnologyLogo: () => null }));
const { LoginForm } = await import("./login-form");

const render = (initialError?: string) => renderToStaticMarkup(
  React.createElement(LoginForm, { returnTo: "/welcome", oauth: { google: false, github: false }, initialError }),
);

describe("available login methods", () => {
  beforeEach(() => vi.stubGlobal("React", React));
  afterEach(() => vi.unstubAllGlobals());

  it("does not offer a demo link", () => {
    expect(render()).not.toContain('href="/api/auth/demo"');
  });

  it("explains why a direct production demo visit returned to login", () => {
    expect(render("demo_unavailable")).toContain("The demo workspace is available in development. Sign in below to use Railor.");
  });

  it("describes unavailable email delivery instead of blaming the email address", () => {
    expect(render("email_unavailable")).toContain("Email sign-in is temporarily unavailable.");
  });
});
