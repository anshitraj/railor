/**
 * A monitor id that is not a UUID used to reach the Postgres driver and come back
 * as 500 internal_error. It must look exactly like an id that does not exist.
 */
import { createHash } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("./alerting", () => ({ backfillWatchlistAlerts: vi.fn(async () => 0) }));
const directory = mkdtempSync(join(tmpdir(), "railor-watchlist-id-"));
process.env.PGLITE_DATA_DIR = directory;
process.env.DATABASE_URL = "";

const { ensureMigrated, getDb, getDbHandle, organizations, apiKeys } = await import("@railor/database");
const { GET, PATCH, DELETE } = await import("../app/v1/watchlists/[id]/route");
const { GET: ALERTS } = await import("../app/v1/watchlists/[id]/alerts/route");
const { createWatchlist } = await import("./watchlists");

const KEY = "rail_test_watchlist_id_check";
let organizationId: string;

beforeAll(async () => {
  await ensureMigrated();
  const db = await getDb();
  const [org] = await db.insert(organizations).values({ name: "Monitor Id Test", slug: "monitor-id-test" }).returning();
  organizationId = org!.id;
  await db.insert(apiKeys).values({ organizationId, label: "test", mode: "test", prefix: KEY.slice(0, 12), keyHash: createHash("sha256").update(KEY).digest("hex") });
}, 30_000);
afterAll(async () => { await (await getDbHandle()).close(); rmSync(directory, { recursive: true, force: true }); });

const operations = [
  ["GET", GET],
  ["PATCH", PATCH],
  ["DELETE", DELETE],
  ["GET alerts", ALERTS],
] as const;

async function call(name: string, handler: (typeof operations)[number][1], id: string) {
  const method = name.split(" ")[0]!;
  const request = new Request("https://railor.test/v1/watchlists/x", {
    method,
    headers: { authorization: `Bearer ${KEY}`, "content-type": "application/json" },
    ...(method === "PATCH" ? { body: JSON.stringify({ label: "renamed" }) } : {}),
  });
  const response = await handler(request, { params: Promise.resolve({ id }) });
  return { status: response.status, code: ((await response.json()) as { error?: { code: string } }).error?.code };
}

describe("a monitor id that cannot exist", () => {
  // Last one is a UUID one character short; the well-formed unknown id is the behaviour to match.
  const ids = ["not-a-uuid", "'; DROP TABLE watchlists; --", "00000000-0000-0000-0000-00000000000", "00000000-0000-4000-8000-000000000000"];

  it.each(operations)("%s answers 404 watchlist_not_found", async (name, handler) => {
    for (const id of ids) {
      expect(await call(name, handler, id), id).toEqual({ status: 404, code: "watchlist_not_found" });
    }
  });

  it("is also a clean 404 when given as a saved corridor to monitor", async () => {
    await expect(createWatchlist(organizationId, null, { target_type: "corridor", target_id: "not-a-uuid" })).rejects.toMatchObject({ status: 404, code: "target_not_found" });
  });
});
