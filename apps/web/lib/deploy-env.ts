/**
 * Where this server is running. Vercel sets VERCEL_*, Cloud Run sets K_SERVICE.
 * Anything that is safer when "this is production" fails closed on both.
 */
export const onCloudRun = (): boolean => Boolean(process.env.K_SERVICE);

export const isProductionDeployment = (): boolean => process.env.VERCEL_ENV === "production" || onCloudRun();

/**
 * Send visitors to the one canonical origin. Off on a Cloud Run test service, which is reached on its own
 * address; deploy/web/go-live.ps1 turns it on when the domain moves.
 */
export const canonicalRedirectEnabled = (): boolean =>
  process.env.VERCEL_ENV === "production" || process.env.RAILOR_CANONICAL_REDIRECT === "enabled";
