import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { eq, sql } from "drizzle-orm";

describe("global-country-coverage seed", () => {
  it("is idempotent and covers all 109 reference countries with real first-party providers", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "railor-global-cov-"));
    const prevUrl = process.env.DATABASE_URL;
    const prevDir = process.env.PGLITE_DATA_DIR;
    const prevAllow = process.env.RAILOR_ALLOW_EMBEDDED_DB;
    process.env.DATABASE_URL = "";
    process.env.PGLITE_DATA_DIR = dir;
    process.env.RAILOR_ALLOW_EMBEDDED_DB = "true";

    const { ensureMigrated, getDb, getDbHandle } = await import("./client.js");
    const s = await import("./schema.js");
    const { bootstrapGlobalCountryCoverage } = await import("./seed/global-country-coverage.js");

    const { close } = await getDbHandle();
    try {
      await ensureMigrated();
      const first = await bootstrapGlobalCountryCoverage();
      const second = await bootstrapGlobalCountryCoverage();

      assert.ok(first.some((line) => line.includes("destination capabilities created:")));
      assert.ok(first.some((line) => line.includes("entity capabilities created:") && !line.endsWith(": 0")));
      assert.ok(second.some((l) => l.startsWith("providers created: 0")));
      assert.ok(second.includes("destination capabilities created: 0"));
      assert.ok(second.includes("entity capabilities created: 0"));
      assert.ok(second.includes("named rails created: 0"));

      const db = await getDb();
      const allCountries = await db.select({ code: s.countries.code }).from(s.countries);
      const covered = await db
        .select({
          dest: s.providerCapabilities.destinationCountry,
          count: sql<number>`count(distinct ${s.providers.id})::int`,
        })
        .from(s.providerCapabilities)
        .innerJoin(s.providers, eq(s.providers.id, s.providerCapabilities.providerId))
        .where(
          sql`${s.providers.isDemo} = false AND ${s.providerCapabilities.destinationCountry} IS NOT NULL AND ${s.providerCapabilities.availability} IN ('supported', 'partial')`,
        )
        .groupBy(s.providerCapabilities.destinationCountry);

      const entityCovered = await db
        .select({
          entity: s.providerCapabilities.entityCountry,
          count: sql<number>`count(distinct ${s.providers.id})::int`,
        })
        .from(s.providerCapabilities)
        .innerJoin(s.providers, eq(s.providers.id, s.providerCapabilities.providerId))
        .where(
          sql`${s.providers.isDemo} = false AND ${s.providerCapabilities.entityCountry} IS NOT NULL AND ${s.providerCapabilities.availability} IN ('supported', 'partial')`,
        )
        .groupBy(s.providerCapabilities.entityCountry);

      const seededSlugs = new Set(
        (await db.select({ slug: s.providers.slug }).from(s.providers)).map((r) => r.slug),
      );
      for (const slug of [
        "remote", "oyster", "multiplier", "gusto", "ontop", "rippling", "deel",
        "stc-pay", "sadapay", "nayapay", "sentbe", "hanpass", "bigpay", "merchantrade",
        "polar", "mollie", "square", "hitpay", "mercado-pago", "paymongo", "xendit", "tap-payments", "ziina",
        "payoneer", "paypal", "skrill", "airtm", "paddle", "ruul", "dlocal", "onafriq",
        "ecobank", "standard-bank", "absa", "mtn-momo", "innbucks", "kushki", "banco-general",
        "bank-audi", "banca-intesa-rs", "bna-algerie", "raiffeisen-al", "islandsbanki",
        "mpesa-mz", "benefitpay", "nbk", "bank-muscat", "myfatoorah", "paytabs", "iyzico", "uala", "wechat-pay", "esewa",
      ]) {
        assert.ok(seededSlugs.has(slug), `expected provider ${slug} to be seeded`);
      }

      const entityCountrySet = new Set(entityCovered.map((r) => r.entity));
      for (const cc of ["GB", "DE", "FR", "NL", "SG", "AU", "ID", "PH", "MY", "PK", "AE", "SA", "KW", "BR", "MX", "CO", "CL", "ZA", "NG", "KE", "ZW", "SV", "EC", "LB", "RS", "DZ", "CD", "PA", "IS", "MZ", "AL", "BH", "OM", "CM", "SN", "DO"]) {
        assert.ok(entityCountrySet.has(cc), `expected entity onboarding coverage for ${cc}`);
      }

      const railCountries = await db
        .select({ cc: s.namedRails.countryCode })
        .from(s.namedRails)
        .groupBy(s.namedRails.countryCode);

      assert.equal(allCountries.length, 109);
      assert.equal(covered.length, 109);
      assert.equal(entityCovered.length, 109);
      assert.equal(railCountries.length, 109);
      const minProviders = Math.min(...covered.map((r) => Number(r.count)));
      const minEntities = Math.min(...entityCovered.map((r) => Number(r.count)));
      assert.ok(minProviders >= 25, `expected every country to have >= 25 real providers, lowest was ${minProviders}`);
      assert.ok(minEntities >= 15, `expected every country to have >= 15 real entity providers, lowest was ${minEntities}`);
    } finally {
      await close();
      fs.rmSync(dir, { recursive: true, force: true });
      if (prevUrl === undefined) delete process.env.DATABASE_URL;
      else process.env.DATABASE_URL = prevUrl;
      if (prevDir === undefined) delete process.env.PGLITE_DATA_DIR;
      else process.env.PGLITE_DATA_DIR = prevDir;
      if (prevAllow === undefined) delete process.env.RAILOR_ALLOW_EMBEDDED_DB;
      else process.env.RAILOR_ALLOW_EMBEDDED_DB = prevAllow;
    }
  });
});
