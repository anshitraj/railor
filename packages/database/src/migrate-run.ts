import "./dev-env.js";
import { sql } from "drizzle-orm";
import { checkCloudSql } from "./cloud-sql.js";
import { getDbHandle, isLocalDatabaseUrl, pendingMigrations } from "./client.js";

async function main() {
  const args = process.argv.slice(2).filter((arg) => arg !== "--");
  if (args.length > 1 || args.some(arg => !["--dry-run", "--confirm-remote"].includes(arg))) {
    throw new Error("Invalid migration arguments");
  }
  const url = process.env.DATABASE_URL;
  const cloud = !!process.env.CLOUD_RUN_JOB || !!process.env.RAILOR_SQL_CONNECTION ||
    process.env.NODE_ENV === "production" || !isLocalDatabaseUrl(url) || args.includes("--confirm-remote");
  if (cloud) {
    checkCloudSql(url, process.env.RAILOR_SQL_CONNECTION);
    if (!args.length) throw new Error("Explicit migration mode required");
  }
  const handle = await getDbHandle();
  try {
    if (cloud) {
      const check = await handle.db.execute(sql`
        select current_database() = 'railor' and current_user = 'railor_app'
          and to_regclass('public.users') is not null
          and exists (select 1 from drizzle.__drizzle_migrations) as ok
      `) as unknown as { rows: Array<{ok: boolean}> };
      if (!check.rows[0]?.ok) throw new Error("Unexpected migration target");
    }
    const pending = await pendingMigrations(handle);
    console.log(cloud ? "Cloud SQL" : handle.driver, "pending migrations", pending.length, pending.join(", "));
    if (args.includes("--dry-run") || !pending.length) return;
    await handle.migrate();
    if ((await pendingMigrations(handle)).length) throw new Error("Unapplied migrations remain");
    console.log("Schema is current");
  } finally {
    await handle.close();
  }
}

main().catch(() => {
  console.error("Migration stopped. Check the Cloud SQL job, target, migration mode and migration history.");
  process.exitCode = 1;
});
