/**
 * Browser telemetry, loaded after the page is idle and only when keys are set:
 *
 *  - Errors: Sentry, sent through our own /monitoring route, so the Content Security
 *    Policy keeps `connect-src 'self'` and ad blockers don't drop the reports.
 *  - Analytics: PostHog in memory-only mode, through our own /ingest rewrite. It
 *    writes no cookies and nothing to localStorage or sessionStorage, takes no
 *    session recordings and no autocapture, and honours Do Not Track. Because nothing
 *    is stored, a reload counts as a new visitor: page views and events are exact,
 *    unique-visitor counts are not. That trade keeps the privacy policy's cookie
 *    statement true.
 */

type Props = Record<string, string | number | boolean | null | undefined>;

const SENTRY_DSN = process.env.NEXT_PUBLIC_SENTRY_DSN;
const POSTHOG_KEY = process.env.NEXT_PUBLIC_POSTHOG_KEY;

export async function startTelemetry(): Promise<void> {
  if (window.__railorTelemetry) return;
  const hooks: NonNullable<Window["__railorTelemetry"]> = {};

  if (SENTRY_DSN) {
    const Sentry = await import("@sentry/nextjs");
    Sentry.init({
      dsn: SENTRY_DSN,
      tunnel: "/monitoring",
      environment: process.env.NEXT_PUBLIC_VERCEL_ENV ?? process.env.NODE_ENV,
      // Collect as little as possible: no user info, cookies, headers, request bodies or query strings (which can hold amounts).
      dataCollection: { userInfo: false, cookies: false, httpHeaders: false, httpBodies: [], urlQueryParams: false },
      tracesSampleRate: 0,
      // Errors only: no performance traces, no session replay, so nothing is written to the browser either.
      integrations: (defaults) => defaults.filter((integration) => !/replay|feedback/i.test(integration.name)),
      ignoreErrors: ["ResizeObserver loop limit exceeded", "ResizeObserver loop completed with undelivered notifications"],
    });
    hooks.report = (error, context) => Sentry.captureException(error, context ? { extra: context } : undefined);
  }

  if (POSTHOG_KEY) {
    const { default: posthog } = await import("posthog-js");
    posthog.init(POSTHOG_KEY, {
      api_host: "/ingest",
      // Keep the SDK loader out of streamed React content (including JSON-LD).
      external_scripts_inject_target: "head",
      ui_host: process.env.NEXT_PUBLIC_POSTHOG_UI_HOST ?? "https://us.posthog.com",
      persistence: "memory",
      autocapture: false,
      capture_pageview: false,
      capture_pageleave: false,
      disable_session_recording: true,
      disable_surveys: true,
      person_profiles: "identified_only",
      respect_dnt: true,
      ip: false,
      // Page speed as real visitors feel it (replaces Vercel Speed Insights).
      capture_performance: { web_vitals: true, network_timing: false },
    });
    hooks.track = (name, props) => posthog.capture(name, props as Props | undefined);
  }

  window.__railorTelemetry = hooks;
}
