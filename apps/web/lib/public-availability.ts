// Only a resource limit can use the public, data-free view. A real migration
// mismatch must still stop the application. Never use this to authorize a request.
export function onQuota<T>(fallback: T) {
  return (error: unknown) => {
    if ((error as { code?: string } | null)?.code === "53000") return fallback;
    throw error;
  };
}

export function staticDuringOutage(path: string) {
  return ["/pricing", "/providers", "/company", "/company/roadmap", "/guides", "/help", "/contact"].includes(path)
    || /^\/(legal|guides)\/[^/]+$/.test(path);
}
