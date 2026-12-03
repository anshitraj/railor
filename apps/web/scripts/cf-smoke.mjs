// Boots the Cloudflare build locally, requests the main pages and fails if any of them errors.
// Run after `opennextjs-cloudflare build`; settings come from apps/web/.dev.vars.
import { unstable_dev } from "wrangler";

const worker = await unstable_dev(".open-next/worker.js", { config: "wrangler.jsonc", experimental: { disableExperimentalWarning: true }, logLevel: "error" });
const required = ["/robots.txt", "/company", "/", "/login", "/prices?from=USD&to=INR&amount=1000", "/app/prices", "/api/health/live", "/api/logos/wise"];
// These call outside providers, so they are reported but don't fail the check.
const informational = ["/api/prices/ticker", "/api/prices?from=USD&to=INR&amount=1000"];
let failed = 0;
for (const path of [...required, ...informational]) {
  try {
    const response = await worker.fetch(path, { headers: { "user-agent": "Mozilla/5.0 Chrome/140", "sec-fetch-site": "same-origin" }, signal: AbortSignal.timeout(120_000) });
    const text = await response.text();
    console.log(response.status, path, text.length, "bytes", (text.match(/<title>([^<]*)/)?.[1] ?? text.slice(0, 120)).replace(/\s+/g, " "));
    if (response.status >= 500 && required.includes(path)) failed += 1;
  } catch (error) {
    console.log("ERR", path, String(error).slice(0, 300));
    if (required.includes(path)) failed += 1;
  }
}
await worker.stop();
console.log(failed ? `${failed} required page(s) failed` : "All required pages answered");
process.exit(failed ? 1 : 0);
