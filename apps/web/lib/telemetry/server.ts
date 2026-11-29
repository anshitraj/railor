import * as Sentry from "@sentry/nextjs";
import type { Instrumentation } from "next";

const dsn = () => process.env.SENTRY_DSN ?? process.env.NEXT_PUBLIC_SENTRY_DSN;

/** Server error monitoring (Node runtime only). With no DSN nothing is initialised and nothing is sent. */
export function startServerTelemetry(): void {
  const key = dsn();
  if (!key) return;
  Sentry.init({
    dsn: key,
    environment: process.env.VERCEL_ENV ?? process.env.NODE_ENV,
    // Collect as little as possible: no user info, cookies, headers, request bodies or query strings (which can hold amounts).
    dataCollection: { userInfo: false, cookies: false, httpHeaders: false, httpBodies: [], urlQueryParams: false },
    tracesSampleRate: 0,
    // Sign-in links and API keys travel in these; they must never reach a third party.
    beforeSend(event) {
      if (event.request) { delete event.request.cookies; delete event.request.headers; delete event.request.data; }
      return event;
    },
  });
}

export const captureServerError: Instrumentation.onRequestError = (error, request, context) => {
  if (!dsn()) return;
  Sentry.captureRequestError(error, { path: request.path, method: request.method, headers: {} }, context);
};
