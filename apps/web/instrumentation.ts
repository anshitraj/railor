import type { Instrumentation } from "next";

/**
 * Server-side error monitoring. The Node-only code sits behind a plain
 * `NEXT_RUNTIME === "nodejs"` check so the bundler drops it from the edge bundle
 * (the middleware), which would otherwise grow several times over and slow every request.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { startServerTelemetry } = await import("./lib/telemetry/server");
    startServerTelemetry();
  }
}

export const onRequestError: Instrumentation.onRequestError = async (error, request, context) => {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { captureServerError } = await import("./lib/telemetry/server");
    await captureServerError(error, request, context);
  }
};
