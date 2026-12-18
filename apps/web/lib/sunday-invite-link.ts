// Carry the fragment through sign-in in this tab only. It never goes in a request URL.
const key = "railor.sunday.pending";

export function rememberSundayInvite(fragment: string) {
  const code = new URLSearchParams(fragment.slice(1)).get("code");
  try {
    sessionStorage.removeItem(key);
    if (code && /^[A-F0-9]{4}(-[A-F0-9]{4}){4}$/i.test(code)) {
      sessionStorage.setItem(key, JSON.stringify({ code, until: Date.now() + 15 * 60_000 }));
    }
  } catch {
    // Browsers that block storage can still use manual entry.
  }
}

export function takeSundayInvite(): string {
  try {
    const value = sessionStorage.getItem(key);
    if (!value) return "";
    sessionStorage.removeItem(key);
    const { code, until } = JSON.parse(value);
    return typeof code === "string" && until > Date.now() ? code : "";
  } catch {
    return "";
  }
}
