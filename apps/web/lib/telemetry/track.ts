/**
 * The only telemetry import that ships in the main bundle: a few lines that hand
 * events to the SDKs once they have loaded (see client.ts). Without keys, or before
 * the SDKs load, every call does nothing, so product code can call these freely.
 *
 * Never send names, email addresses, amounts or anything typed by a person. Event
 * properties are limited to provider, currency pair and page path.
 */
type Props = Record<string, string | number | boolean | null | undefined>;

interface Hooks {
  track?: (name: string, props?: Props) => void;
  report?: (error: unknown, context?: Props) => void;
}

declare global {
  interface Window { __railorTelemetry?: Hooks }
}

export function track(name: string, props?: Props): void {
  if (typeof window === "undefined") return;
  window.__railorTelemetry?.track?.(name, props);
}

/** Reports a caught error to error monitoring. The `digest` links it to the server log line. */
export function reportError(error: unknown, context?: Props): void {
  if (typeof window === "undefined") return;
  window.__railorTelemetry?.report?.(error, context);
}
