import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ unstable_cache: (load: () => unknown) => load }));
vi.mock("@railor/database", async importOriginal => ({
  ...await importOriginal<typeof import("@railor/database")>(),
  getDb: vi.fn(),
}));

it("requires two distinct public providers on the same date, route, amount and profile", async () => {
  const { getDb } = await import("@railor/database");
  const { comparisonCoverage } = await import("./comparison-coverage");
  const db = new PGlite();
  try {
    vi.mocked(getDb).mockResolvedValue(drizzle(db) as unknown as Awaited<ReturnType<typeof getDb>>);
    await db.exec(`
      create table quote_snapshots (
        source_currency text, destination_currency text, amount numeric,
        profile text, provider_slug text, observed_on date, basis text, recipient_amount numeric
      );
      insert into quote_snapshots values
        ('EUR','GBP',1000,'personal','alpha',current_date,'live_public',100),
        ('EUR','GBP',1000,'personal','beta',current_date,'published',110),
        ('GBP','EUR',1000,'personal','alpha',current_date,'live_public',100),
        ('GBP','EUR',1000,'personal','market:alpha',current_date,'live_public',100),
        ('GBP','EUR',1000,'personal','beta',current_date,'exact',100),
        ('GBP','EUR',1000,'personal','beta',current_date - 1,'published',100),
        ('GBP','EUR',1000,'business','beta',current_date,'published',100),
        ('GBP','EUR',500,'personal','beta',current_date,'published',100),
        ('PKR','GBP',1000,'personal','alpha',current_date - 10,'live_public',100),
        ('PKR','GBP',1000,'personal','beta',current_date - 10,'live_public',110);
    `);
    expect(await comparisonCoverage()).toEqual([
      { from: "EUR", to: "GBP", profile: "personal" },
      { from: "USD", to: "INR", profile: "business" },
    ]);
  } finally {
    await db.close();
  }
}, 30_000);
