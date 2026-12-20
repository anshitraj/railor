/**
 * The Postgres pool must survive a dropped idle connection. Run: pnpm --filter @railor/database test
 */
import { describe, it, mock } from "node:test";
import assert from "node:assert/strict";
import pg from "pg";
import { checkCloudSql } from "./cloud-sql.js";
import { isLocalDatabaseUrl, keepPoolAlive, pendingMigrations, type DbHandle } from "./client.js";

describe("keepPoolAlive", () => {
  it("turns an idle-connection error into a warning instead of an uncaught exception", async () => {
    const warn = mock.method(console, "warn", () => {});
    const bare = new pg.Pool({ connectionString: "postgres://railor@127.0.0.1:1/railor" });
    const kept = new pg.Pool({ connectionString: "postgres://railor@127.0.0.1:1/railor" });
    try {
      // Without a listener Node throws the error, which is what crashed production.
      assert.throws(() => bare.emit("error", new Error("Connection terminated unexpectedly")), /Connection terminated/);
      keepPoolAlive(kept);
      assert.doesNotThrow(() => kept.emit("error", new Error("Connection terminated unexpectedly")));
      assert.equal(warn.mock.callCount(), 1);
      assert.match(String(warn.mock.calls[0]!.arguments[0]), /Connection terminated unexpectedly/);
    } finally {
      warn.mock.restore();
      await Promise.all([bare.end(), kept.end()]);
    }
  });
});

describe("reading migration history", () => {
  const failedRead = (code: string) => ({
    db: { execute: async () => { throw new Error("read failed", { cause: { code } }); } },
  }) as unknown as DbHandle;

  it("reports a quota failure without claiming every migration is pending", async () => {
    await assert.rejects(pendingMigrations(failedRead("53000")), { code: "53000" });
    await assert.rejects(pendingMigrations(failedRead("08006")), { code: "08006" });
  });

  it("recognizes a fresh database without a migration table", async () => {
    assert.ok((await pendingMigrations(failedRead("42P01"))).length > 0);
  });
});

describe("Cloud SQL deployment guard", () => {
  const instance = "example:us-east5:railor-primary-pg18";
  const url = "postgresql://railor_app:example@localhost/railor?host=" +
    encodeURIComponent("/cloudsql/" + instance) + "&sslmode=disable";

  it("treats a localhost socket override as hosted", () => {
    assert.equal(isLocalDatabaseUrl(url), false);
    assert.equal(isLocalDatabaseUrl("postgres://localhost/db?host=elsewhere"), false);
    assert.equal(isLocalDatabaseUrl("postgres://localhost:5433/db"), true);
    assert.doesNotThrow(() => checkCloudSql(url, instance));
  });

  it("rejects malformed URLs, wrong targets, roles and duplicate host parameters", () => {
    for (const bad of [undefined, "invalid", "postgres://user@example.org/db",
      url.replace("railor_app", "railor_worker"), url.replace("us-east5", "us-east1"),
      url.replace("/railor?", "/trial?"), url + "&host=localhost"]) {
      assert.throws(() => checkCloudSql(bad, instance), /Cloud SQL/);
    }
    assert.throws(() => checkCloudSql(url, undefined), /Cloud SQL/);
  });
});
