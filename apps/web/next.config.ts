import path from "node:path";
import dotenv from "dotenv";
import type { NextConfig } from "next";
import { strongEtagRules } from "./lib/static-etags";

// Next only auto-loads .env* from its own cwd (apps/web). This is a pnpm
// workspace with one .env at the repo root — apps/worker's config.py already
// loads it from there (see load_dotenv in config.py). @next/env's
// loadEnvConfig looked like the "correct" tool for this but silently no-oped
// here (returned loadedEnvFiles: [] despite the file existing at the resolved
// path) — plain dotenv.config() doesn't have whatever internal state that
// was tripping over. `override: false` matches the intent either way: values
// already set (e.g. by Vercel/Railway's own dashboard injection) win.
dotenv.config({ path: path.resolve(__dirname, "..", "..", ".env"), override: false });

const config: NextConfig = {
  distDir: process.env.RAILOR_NEXT_DIST_DIR ?? ".next",
  // The Cloud Run image (deploy/web/Dockerfile) runs the traced standalone server. Off everywhere else.
  ...(process.env.RAILOR_STANDALONE === "1"
    ? { output: "standalone" as const, outputFileTracingRoot: path.resolve(__dirname, "..", "..") }
    : {}),
  reactStrictMode: true,
  poweredByHeader: false,
  // The nonce layout makes every UI route dynamic. Reusing the initial route's
  // cached loading screen forces a second render even on a fast return to Home.
  experimental: { staleTimes: { static: 0 } },
  // The provider graph, reference data and platform counts are shared, slow to
  // compute and rarely change: served from a per-process stale-while-revalidate
  // cache (packages/core repository.ts). Inlined at build so serverless
  // functions get it too; "0" disables. Tests never set it and read fresh.
  env: { RAILOR_READ_CACHE_MS: process.env.RAILOR_READ_CACHE_MS ?? "120000" },
  transpilePackages: ["@railor/ui", "@railor/core", "@railor/database", "@railor/types"],
  // Railor never uses next/image (logos are served by /api/logos), so the
  // image-optimization endpoint is pure attack surface: keep it off.
  images: { unoptimized: true },
  // Photos, posters and the hero film never change under the same name: let browsers and the CDN
  // keep them instead of revalidating (Next's default for /public is max-age=0) on every visit.
  async headers() {
    const longLived = [{ key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=604800" }];
    return [
      { source: "/video/:path*", headers: longLived },
      // A strong ETag per film, so Cloud CDN can cache them in byte ranges (see lib/static-etags.ts).
      ...strongEtagRules(path.join(__dirname, "public"), "video"),
      { source: "/images/:path*", headers: longLived },
      // Brand marks and provider logos: dozens per page, and each revalidation is a round trip.
      { source: "/brand/:path*", headers: longLived },
      { source: "/flags/:path*", headers: longLived },
      { source: "/geo/:path*", headers: longLived },
      { source: "/fonts/:path*", headers: longLived },
    ];
  },
  // Analytics goes through our own origin (see lib/telemetry/client.ts), so the Content Security Policy
  // needs no extra host. EU projects: set POSTHOG_REGION=eu.
  async rewrites() {
    const region = process.env.POSTHOG_REGION === "eu" ? "eu" : "us";
    return [
      // iOS asks for these by fixed names before reading the page; serve the app's own icon.
      { source: "/apple-touch-icon:suffix(|-precomposed|-\\d+x\\d+|-\\d+x\\d+-precomposed).png", destination: "/apple-icon.png" },
      { source: "/ingest/static/:path*", destination: `https://${region}-assets.i.posthog.com/static/:path*` },
      { source: "/ingest/:path*", destination: `https://${region}.i.posthog.com/:path*` },
    ];
  },
  skipTrailingSlashRedirect: true,
  async redirects() {
    return [
      { source: "/privacy", destination: "/legal/privacy", permanent: true },
      { source: "/terms", destination: "/legal/terms", permanent: true },
      // Addresses people and assistants guess (each was a 404 in the logs). Temporary, so a real page can take one later.
      ...["/about", "/about-us", "/team"].map((source) => ({ source, destination: "/company", permanent: false })),
      ...["/contact-us", "/contacts", "/support"].map((source) => ({ source, destination: "/contact", permanent: false })),
      { source: "/privacy-policy", destination: "/legal/privacy", permanent: false },
      { source: "/terms-of-service", destination: "/legal/terms", permanent: false },
      { source: "/legal", destination: "/legal/terms", permanent: false },
    ];
  },
  serverExternalPackages: ["@electric-sql/pglite", "pg", "playwright-core"],
  // ensureMigrated() reads packages/database/drizzle/*.sql off disk at
  // runtime (drizzle-orm's migrator does a plain fs.readdir, not an import),
  // so Next's output-file-tracing never discovers it on its own — every
  // route that calls it would 500 on Vercel with the migrations folder
  // missing from the deployed function bundle.
  outputFileTracingIncludes: {
    "/**": ["../../packages/database/drizzle/**/*"],
  },
  // Workspace packages are ESM-correct TypeScript: they import siblings with a
  // ".js" specifier. Teach the bundler to resolve those to the .ts/.tsx source.
  webpack: (config) => {
    config.resolve.extensionAlias = {
      ".js": [".ts", ".tsx", ".js"],
      ".jsx": [".tsx", ".jsx"],
    };
    return config;
  },
};

export default config;
