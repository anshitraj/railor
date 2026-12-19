/** A full navigation discards the previous workspace's forms, chat and cached data. */
export async function switchWorkspace(organizationId?: string): Promise<string | undefined> {
  try {
    const response = await fetch("/api/workspaces/switch", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(organizationId === undefined ? { personal: true } : { organizationId }),
      signal: AbortSignal.timeout(20_000),
    });
    if (response.status === 401) {
      window.location.assign("/login");
      return;
    }
    const result = await response.json();
    if (!response.ok) return typeof result.error === "string" ? result.error : "Couldn’t switch workspace. Try again.";
    if (typeof result.destination !== "string" || !result.destination.startsWith("/app/")) {
      return "Refresh this page and try again.";
    }
    window.location.assign(result.destination);
  } catch {
    return "Couldn’t reach Railor. Check your connection and try again.";
  }
}
