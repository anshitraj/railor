/**
 * The coverage counts Railor publishes as text. Pages, metadata and llms.txt read
 * them from here so they cannot drift apart. They count different things, so every
 * sentence that prints one has to say which.
 *
 * The homepage's "mapped providers" figures are a fourth set, counted live from the
 * database in site-stats.ts.
 */
// Middleware reaches this file through seo.ts: import the vocabulary only, never the "@railor/core" barrel.
import { COUNTRY_TERMS } from "@railor/core/vocab";

/** Countries with their own comparison page (/send-money/[country]). */
export const COUNTRY_PAGE_COUNT = COUNTRY_TERMS.length;

/** The distinct currencies those countries receive. */
export const CURRENCY_COUNT = new Set(COUNTRY_TERMS.map((country) => country.defaultCurrency)).size;
