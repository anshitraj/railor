import { eq } from "drizzle-orm";
import { getDb, platformSettings } from "@railor/database";

/**
 * Partner (affiliate) links: what Railor earns when a visitor signs up with a
 * provider. An operator pastes them in Operations, and only the /go page reads
 * them, after the visitor has already chosen a provider. Nothing that prices,
 * ranks or recommends may import this module; affiliates.test.ts enforces that.
 */
export type PartnerLinks = Readonly<Record<string, string>>;

const SETTING = "affiliate.links";
const MAX_LENGTH = 800;
/** Where a programme takes the page to open (a deep link), so the amount and pair still carry over. */
const DEEP_LINK = "{url}";

/** The link as it may be stored, or null when it is not a safe https link. */
export function checkPartnerLink(value: string): string | null {
  const link = value.trim();
  if (!link || link.length > MAX_LENGTH || /\s/.test(link) || link.split(DEEP_LINK).length > 2) return null;
  try {
    const a = new URL(link.replace(DEEP_LINK, "a"));
    const b = new URL(link.replace(DEEP_LINK, "b"));
    if (a.protocol !== "https:" || a.username || a.password || !a.hostname.includes(".")) return null;
    // The page to open may fill in a path or query, never the site the visitor is sent to.
    if (a.host !== b.host) return null;
    return link;
  } catch {
    return null;
  }
}

/** The address to send the visitor to: the partner link, carrying their page when the programme allows it. */
export function partnerHref(link: string, destination: string): string {
  return link.replace(DEEP_LINK, encodeURIComponent(destination));
}

/** A saved link or an explicit removal in Operations takes precedence over the deployment default. */
export function resolvePartnerLinks(stored: Record<string, unknown>, dashxCode?: string): PartnerLinks {
  const code = dashxCode?.trim();
  const defaults = code && /^[A-Za-z0-9_-]{1,128}$/.test(code)
    ? { dashx: `https://gateway.dashx.xyz/signup?ref=${code}` }
    : {};
  return Object.fromEntries(
    Object.entries({ ...defaults, ...stored }).flatMap(([slug, link]) => {
      const safe = typeof link === "string" ? checkPartnerLink(link) : null;
      return safe ? [[slug, safe]] : [];
    }),
  );
}

async function storedPartnerLinks(): Promise<Record<string, unknown>> {
  const db = await getDb();
  const [row] = await db.select({ value: platformSettings.value }).from(platformSettings).where(eq(platformSettings.key, SETTING));
  const value = row?.value;
  return value && typeof value === "object" && !Array.isArray(value) ? { ...value } : {};
}

export async function getPartnerLinks(): Promise<PartnerLinks> {
  return resolvePartnerLinks(await storedPartnerLinks(), process.env.DASHX_REFERRAL_CODE);
}

/** Saves one provider's link, or removes it when `link` is null. */
export async function setPartnerLink(slug: string, link: string | null, operatorId: string): Promise<void> {
  // Never copy deployment defaults into an unrelated operator edit. A null disables the default.
  const links = await storedPartnerLinks();
  if (link || slug === "dashx") links[slug] = link;
  else delete links[slug];
  const db = await getDb();
  const set = { value: links, updatedBy: operatorId, updatedAt: new Date() };
  await db.insert(platformSettings).values({ key: SETTING, ...set }).onConflictDoUpdate({ target: platformSettings.key, set });
}
