// Dedicated loopback service for the scheduler. Never expose this endpoint.
import { chromium } from "playwright-core";

const endpoint = new URL(process.env.RAILOR_PRICING_BROWSER_WS ?? "about:blank");
if (endpoint.protocol !== "ws:" || endpoint.hostname !== "127.0.0.1" ||
    !endpoint.port || endpoint.username || endpoint.password || endpoint.search || endpoint.hash ||
    !/^\/[a-zA-Z0-9_-]{32,}$/.test(endpoint.pathname)) {
  throw new Error("Expected private loopback browser configuration with a random path.");
}
const env = {};
for (const key of ["PATH","HOME","USERPROFILE","LOCALAPPDATA","SYSTEMROOT","TEMP","TMP","LANG"]) {
  if (process.env[key]) env[key] = process.env[key];
}
const server = await chromium.launchServer({
  host: endpoint.hostname, port: Number(endpoint.port), wsPath: endpoint.pathname,
  chromiumSandbox: true, headless: true, executablePath: process.env.RAILOR_CHROMIUM_PATH || undefined,
  env,
});
server.on("close", () => { process.exitCode = 1; });
