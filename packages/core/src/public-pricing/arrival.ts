/** Only a timestamp with an explicit zone identifies an elapsed duration.
 * Date-only labels and expired estimates cannot promise bank delivery. */
export function arrivalMinutes(stamp: string | undefined, now: Date) {
  if (!stamp || !/^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d+)?)?(?:Z|[+-]\d\d:\d\d)$/i.test(stamp)) return;
  const date = stamp.slice(0, 10);
  const midnight = Date.parse(date);
  if (!Number.isFinite(midnight) || new Date(midnight).toISOString().slice(0, 10) !== date) return;
  const minutes = Math.ceil((Date.parse(stamp) - now.getTime()) / 60_000);
  return minutes > 0 && minutes <= 366 * 1440 ? minutes : undefined;
}

export function quotedDuration(minutes?: number) {
  if (minutes == null || !Number.isFinite(minutes) || minutes <= 0 || minutes > 366 * 1440) return null;
  // Keep the provider's quote-relative interval. For multi-day transfers
  // show the next whole hour, never an earlier arrival than the quoted ETA.
  const total = minutes >= 1440 ? Math.ceil(minutes / 60) * 60 : Math.ceil(minutes);
  const days = Math.floor(total / 1440), hours = Math.floor(total % 1440 / 60), mins = total % 60;
  return [days && days + (days === 1 ? " day" : " days"), hours && hours + (hours === 1 ? " hr" : " hrs"),
    mins && mins + " min"].filter(Boolean).join(" ");
}
