import { z } from "zod";
import { getSession } from "../../../../lib/auth";
import { getSundayAccess } from "../../../../lib/sunday-access";
import { THRESHOLD_CHOICES, WATCH_PROFILES, deleteWatch, getWatch, listAlerts, markAlertsRead, runWatch, savePartners, saveWatch, watchOptions, watchSavings, watchStanding } from "../../../../lib/sunday-watch";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "private, no-store" } });

async function access() {
  const session = await getSession();
  const org = session?.organization;
  if (!session || !org) return { error: json({ error: "Sign in first." }, 401) } as const;
  const sunday = await getSundayAccess(session.user, org);
  if (!sunday.allowed) return { error: json({ error: "Sunday is invite only." }, 403) } as const;
  return { session, org, company: sunday.company } as const;
}

const Partners = z.array(z.object({
  from: z.string().min(3).max(4),
  to: z.string().length(3),
  name: z.string().trim().min(1).max(80),
  feeBps: z.number().min(0).max(2_000),
  fxMarkupBps: z.number().min(0).max(2_000),
  fixedFee: z.number().min(0).max(100_000),
  monthlyVolume: z.number().min(0).max(10_000_000_000),
  typicalAmount: z.number().min(0).max(100_000_000),
})).max(12);

const Body = z.object({
  // Empty when the company buys payouts rather than being a provider Railor prices.
  companySlug: z.string().trim().max(80),
  companyName: z.string().trim().min(1).max(120),
  rivals: z.array(z.string().trim().max(80)).max(12),
  corridors: z.array(z.object({ from: z.string().min(3).max(4), to: z.string().length(3) })).min(1).max(8),
  profile: z.enum(WATCH_PROFILES),
  thresholdBps: z.number().int().min(1).max(500),
  emailEnabled: z.boolean(),
  partners: Partners.optional(),
});

const PartnerList = z.object({ partners: Partners });

/** GET: the watch, where the company stands today, recent alerts, and what can be watched. */
export async function GET(request: Request) {
  const ctx = await access();
  if ("error" in ctx) return ctx.error;
  const watch = await getWatch(ctx.org.id);
  const profileParam = new URL(request.url).searchParams.get("profile");
  const profile = (WATCH_PROFILES as readonly string[]).includes(profileParam ?? "") ? (profileParam as (typeof WATCH_PROFILES)[number]) : ((watch?.profile as (typeof WATCH_PROFILES)[number]) ?? "business");
  const [options, standing, alerts, savings] = await Promise.all([
    watchOptions(profile),
    watch ? watchStanding(watch) : Promise.resolve([]),
    listAlerts(ctx.org.id, 20),
    watch ? watchSavings(watch) : Promise.resolve([]),
  ]);
  return json({ watch, standing, alerts, savings, options, profile, thresholds: THRESHOLD_CHOICES, company: ctx.company, organization: ctx.org.name });
}

/** PUT: start or change the watch. Checks the latest prices at once, so the first alerts appear without waiting a day. */
export async function PUT(request: Request) {
  const ctx = await access();
  if ("error" in ctx) return ctx.error;
  let input: z.infer<typeof Body>;
  try {
    input = Body.parse(await request.json());
  } catch {
    return json({ error: "Pick at least one corridor and how big a move to report." }, 400);
  }
  const watch = await saveWatch(ctx.org.id, ctx.session.user.id, input);
  await runWatch(watch).catch(() => []);
  const [standing, alerts, savings] = await Promise.all([watchStanding(watch), listAlerts(ctx.org.id, 20), watchSavings(watch)]);
  return json({ watch, standing, alerts, savings });
}

/** DELETE: stop watching. */
export async function DELETE() {
  const ctx = await access();
  if ("error" in ctx) return ctx.error;
  await deleteWatch(ctx.org.id);
  return json({ ok: true });
}

/** POST: mark every alert read. */
export async function POST() {
  const ctx = await access();
  if ("error" in ctx) return ctx.error;
  await markAlertsRead(ctx.org.id);
  return json({ ok: true });
}

/** PATCH: replace the payout partners, the costs Sunday compares against the cheapest public price. */
export async function PATCH(request: Request) {
  const ctx = await access();
  if ("error" in ctx) return ctx.error;
  let input: z.infer<typeof PartnerList>;
  try {
    input = PartnerList.parse(await request.json());
  } catch {
    return json({ error: "Pick a corridor, a partner and what it charges." }, 400);
  }
  const watch = await savePartners(ctx.org.id, input.partners);
  if (!watch) return json({ error: "Start a Sunday watch first." }, 404);
  return json({ watch, savings: await watchSavings(watch) });
}
