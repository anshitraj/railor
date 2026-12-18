import { describe, it, expect, vi } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { takeLimit } from "./rate-limit";

const getDatabase = vi.hoisted(() => vi.fn());
vi.mock("server-only", () => ({}));
vi.mock("@railor/database", () => ({ ensureMigrated: async () => {}, getDb: getDatabase }));

describe("shared request counter", () => {
  it("uses the real counter with a different search path and enforces its cap atomically", async () => {
    const client = new PGlite();
    try {
      await client.exec('create table public.rate_limit_buckets ("key" text not null, window_start timestamptz not null, "count" integer not null, expires_at timestamptz not null, primary key ("key",window_start)); set search_path to pg_catalog;');
      getDatabase.mockResolvedValue(drizzle(client));
      const results = await Promise.all([1, 2, 3].map(() => takeLimit("sample", "synthetic", 2, 86400000)));
      expect(results.filter(r => r.ok)).toHaveLength(2);
      expect(results.map(r => r.remaining).sort()).toEqual([0, 0, 1]);
      expect((await client.query('select "count" from public.rate_limit_buckets')).rows).toEqual([{ count: 2 }]);
    } finally { await client.close(); }
  }, 30000);

  it("only retries a rejected undefined-table statement", async () => {
    const execute = vi.fn().mockRejectedValueOnce({ cause: { code: "42P01" } }).mockResolvedValueOnce({ rows: [{ count: 1 }] });
    getDatabase.mockResolvedValue({ execute });
    expect((await takeLimit("sample", "synthetic", 2, 60000)).ok).toBe(true);
    expect(execute).toHaveBeenCalledTimes(2);
    execute.mockRejectedValue({ code: "ECONNRESET" });
    await expect(takeLimit("sample", "synthetic", 2, 60000)).rejects.toMatchObject({ code: "ECONNRESET" });
    expect(execute).toHaveBeenCalledTimes(3);
  });
});
