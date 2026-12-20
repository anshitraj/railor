import type { Config } from "drizzle-kit";

// Schema pushes are local only. Production uses the controlled Cloud SQL job.
if (process.argv.includes("push")) {
  const url = new URL(process.env.DATABASE_URL || "postgresql://localhost");
  if (process.env.NODE_ENV === "production" || process.env.RAILOR_SQL_CONNECTION ||
      !["localhost", "127.0.0.1", "[::1]", "db", "postgres"].includes(url.hostname) ||
      url.searchParams.has("host") || url.searchParams.has("hostaddr")) {
    throw new Error("Schema push is limited to local development.");
  }
}

/**
 * Migrations are *generated* offline (`pnpm db:generate`) and *applied* by
 * `src/migrate-run.ts`, which works against both drivers — embedded PGlite for a
 * zero-setup dev machine and real Postgres when DATABASE_URL is present.
 */
export default {
  schema: "./src/schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
  dbCredentials: {
    url: process.env.DATABASE_URL ?? "postgresql://railor:railor@localhost:5433/railor",
  },
  strict: false,
  verbose: true,
} satisfies Config;
