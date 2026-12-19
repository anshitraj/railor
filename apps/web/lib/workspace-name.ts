type Identity = { email: string; name?: string | null };

/** This is a suggestion only. The person can correct spelling and word breaks in setup. */
export function suggestedProfileName({ email, name }: Identity) {
  const handle = email.split("@")[0] ?? "";
  const profile = name?.trim();
  const rawLogin = profile?.toLowerCase() === email.toLowerCase() ||
    (profile?.toLowerCase() === handle.toLowerCase() && /[\p{N}_.+]/u.test(handle));
  if (profile && !rawLogin) return profile;
  const words = (handle.split("+")[0] ?? "")
    .replace(/(\p{Ll})(\p{Lu})/gu, "$1 $2")
    .replace(/[^\p{L}\p{M}]+/gu, " ").trim().toLowerCase();
  // A joined handle loses its word boundaries. Only suggest a split for a
  // recognizable suffix with a substantial first part, never for short names.
  const spaced = words.replace(/^([a-z]{4,})(raj|kumar|singh|sharma|patel|smith|jones|brown)$/, "$1 $2");
  return spaced.replace(/(^| )\p{L}/gu, part => part.toUpperCase());
}

function oldHandle(email: string) {
  return (email.split("@")[0] ?? "").replace(/[-_.]+/g, " ").replace(/\b\w/g, c => c.toUpperCase()).trim();
}

/** Clean up old email-generated labels for their owner without renaming shared data. */
export function workspaceDisplayName(name: string, role: string | null, user: Identity) {
  if (role !== "owner" || name !== oldHandle(user.email)) return name;
  return suggestedProfileName(user) || "Personal";
}

export function isDefaultPersonalName(name: string, user: Identity) {
  return name === oldHandle(user.email) || name === (suggestedProfileName(user) || "Personal");
}
