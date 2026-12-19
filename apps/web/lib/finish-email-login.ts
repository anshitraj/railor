import { getSession, type consumeMagicLink } from "./auth";
import { adminRouteHref, isAdminHost } from "./admin-host";
import { createOrganizationForUser } from "./org";
import { appOrigin, safeReturnPath, signInDestination, requestOrigin } from "./security";

export async function finishEmailLogin(request: Request, result: NonNullable<Awaited<ReturnType<typeof consumeMagicLink>>>) {
  const onAdminHost = isAdminHost(request.headers.get("x-forwarded-host") ?? request.headers.get("host"));
  const here = requestOrigin(request);
  const session = await getSession();
  const returnPath = safeReturnPath(result.returnTo);
  const isAdminDestination = onAdminHost || returnPath === "/admin" || returnPath.startsWith("/admin/");
  if (isAdminDestination) {
    const destOrigin = onAdminHost ? here : appOrigin();
    if (!session?.user.isAdmin) {
      return new URL(adminRouteHref("/admin/login?error=not_operator", onAdminHost), destOrigin);
    }
    const target = returnPath.startsWith("/admin") ? returnPath : "/admin";
    return new URL(adminRouteHref(target, onAdminHost), destOrigin);
  }

  const joiningByInvite = returnPath.startsWith("/invite/");
  if (session && !session.organization && !joiningByInvite) {
    await createOrganizationForUser(result.user.id, result.user.email);
  }

  return new URL(signInDestination(result.returnTo, Boolean(session?.organization?.onboardingCompletedAt)), appOrigin());
}
