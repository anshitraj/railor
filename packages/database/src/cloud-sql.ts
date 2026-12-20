/** Production connections use the authenticated Cloud Run Unix socket. */
export function checkCloudSql(url: string | undefined, instance: string | undefined): void {
  const fail = () => { throw new Error("Expected the Railor Cloud SQL socket and application role."); };
  if (!instance || !/^[a-z0-9-]+:[a-z0-9-]+:railor-primary-pg18$/.test(instance)) fail();
  let u: URL;
  try { u = new URL(url ?? ""); } catch { return fail(); }
  const query = u.searchParams;
  if (!["postgresql:", "postgres:"].includes(u.protocol) || u.hostname !== "localhost" ||
      (u.port && u.port !== "5432") || u.pathname !== "/railor" || u.username !== "railor_app" ||
      !u.password || u.hash || query.get("host") !== "/cloudsql/" + instance ||
      query.get("sslmode") !== "disable" || Array.from(query.keys()).length !== 2) fail();
}

export function usesSocket(url: string | undefined): boolean {
  if (!url) return false;
  try {
    const params = new URL(url).searchParams;
    return params.has("host") || params.has("hostaddr");
  } catch { return true; }
}
