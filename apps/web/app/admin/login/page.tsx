import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { Activity, Cpu, Globe2, Layers, ShieldAlert, Sparkles, Terminal } from "lucide-react";
import { getSession } from "../../../lib/auth";
import { adminRouteHref, isAdminHost, resolveMainOrigin } from "../../../lib/admin-host";
import { ADMIN_TOOL_CATEGORIES, ADMIN_TOOLS } from "../../../lib/admin-tools";
import { appOrigin, safeReturnPath } from "../../../lib/security";
import { RailorLogo } from "../../../components/brand";
import { AdminLoginForm } from "../../../components/admin/admin-login-form";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Operator Sign In · admin.railor.xyz",
  robots: { index: false, follow: false },
};

const CATEGORY_ICON = {
  operations: ShieldAlert,
  intelligence: Activity,
  preview: Sparkles,
  product: Globe2,
} as const;

export default async function AdminLoginPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const h = await headers();
  const reqHost = h.get("x-forwarded-host") ?? h.get("host");
  const onAdminHost = h.get("x-railor-admin-host") === "1" || isAdminHost(reqHost);
  const nextRaw = typeof params.next === "string" ? safeReturnPath(params.next, "/admin") : "/admin";
  const returnTo = nextRaw.startsWith("/admin") ? nextRaw : "/admin";

  const session = await getSession();
  if (session?.user.isAdmin) {
    redirect(adminRouteHref(returnTo, onAdminHost));
  }

  let mainOrigin = "https://www.railor.xyz";
  try {
    mainOrigin = resolveMainOrigin(reqHost, appOrigin());
  } catch {
    mainOrigin = resolveMainOrigin(reqHost, mainOrigin);
  }

  const error = typeof params.error === "string" ? params.error : undefined;

  return (
    <main
      id="main"
      className="relative grid min-h-dvh overflow-hidden bg-[#060911] text-white lg:grid-cols-[1.15fr_1fr]"
    >
      {/* Subtle atmospheric glow */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_50%_at_18%_12%,rgba(255,122,61,0.14),transparent_65%),radial-gradient(45%_45%_at_82%_85%,rgba(56,128,255,0.12),transparent_70%)]"
      />

      {/* Left: Command Center & Tools Preview */}
      <section className="relative hidden flex-col justify-between gap-10 border-r border-white/10 p-10 lg:flex xl:p-14">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <RailorLogo tone="light" height={32} priority />
            <span className="rounded-lg border border-white/15 bg-white/[0.06] px-2.5 py-1 font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-[#ff9f72]">
              Admin Command
            </span>
          </div>
          <span className="inline-flex items-center gap-2 rounded-full border border-emerald-400/25 bg-emerald-500/10 px-3 py-1 font-mono text-[11px] text-emerald-300">
            <span className="size-1.5 rounded-full bg-emerald-400" />
            admin.railor.xyz
          </span>
        </div>

        <div className="mx-auto flex w-full max-w-[560px] flex-col gap-7">
          <div>
            <p className="font-mono text-[11.5px] font-semibold uppercase tracking-[0.18em] text-[#ff9f72]">
              Unified Operations &amp; Tools Hub
            </p>
            <h2 className="mt-2 font-display text-[clamp(2rem,3vw,2.75rem)] font-semibold leading-[1.06] tracking-[-0.035em] text-white">
              Every Railor console, crawler, and preview tool in one place.
            </h2>
            <p className="mt-3 text-[14.5px] leading-relaxed text-slate-400">
              Monitor live money gates, inspect organizations, review automated fee diffs, run Gemini discovery, and launch admin-only AI tools directly after sign-in.
            </p>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            {ADMIN_TOOL_CATEGORIES.map((category) => {
              const Icon = CATEGORY_ICON[category.id];
              const items = ADMIN_TOOLS.filter((t) => t.category === category.id);
              return (
                <div
                  key={category.id}
                  className="flex flex-col gap-2 rounded-2xl border border-white/10 bg-white/[0.03] p-4 backdrop-blur-sm"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex size-8 items-center justify-center rounded-xl bg-white/[0.07] text-[#ff9f72]">
                      <Icon size={16} aria-hidden />
                    </span>
                    <span className="rounded-full bg-white/[0.07] px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-300">
                      {items.length} tools
                    </span>
                  </div>
                  <p className="text-[13.5px] font-semibold text-white">{category.label}</p>
                  <p className="text-[12px] leading-relaxed text-slate-400">
                    {items.slice(0, 3).map((t) => t.name).join(" · ")}
                    {items.length > 3 ? ` +${items.length - 3}` : ""}
                  </p>
                </div>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-[12px] text-slate-400">
          <span className="inline-flex items-center gap-1.5">
            <Layers size={13} className="text-slate-500" aria-hidden />
            {ADMIN_TOOLS.length} integrated tools
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Terminal size={13} className="text-slate-500" aria-hidden />
            Append-only operator audit log
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Cpu size={13} className="text-slate-500" aria-hidden />
            Shared .railor.xyz operator session
          </span>
        </div>
      </section>

      {/* Right: Dedicated Operator Sign-In */}
      <section className="relative flex flex-col justify-between px-5 py-8 sm:px-10">
        <div className="flex items-center justify-between lg:justify-end">
          <div className="flex items-center gap-2 lg:hidden">
            <RailorLogo tone="light" height={28} priority />
            <span className="rounded-md bg-white/10 px-2 py-0.5 font-mono text-[10.5px] font-semibold uppercase text-[#ff9f72]">
              Admin
            </span>
          </div>
          <span className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 font-mono text-[11px] text-slate-400">
            noindex · private
          </span>
        </div>

        <div className="my-auto flex items-center justify-center py-8">
          <AdminLoginForm
            returnTo={returnTo}
            onAdminHost={onAdminHost}
            mainOrigin={mainOrigin}
            initialError={error}
            signedInEmail={session && !session.user.isAdmin ? session.user.email : null}
            oauth={{
              google: Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET),
              github: Boolean(process.env.GITHUB_CLIENT_ID && process.env.GITHUB_CLIENT_SECRET),
            }}
          />
        </div>

        <p className="text-center font-mono text-[11px] text-slate-500">
          Authorized Railor operators only · Every action is logged
        </p>
      </section>
    </main>
  );
}
