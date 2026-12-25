import type { PriceRow } from "@railor/core";

type Timing = { label: string; minutes: number };
const unknown = Number.POSITIVE_INFINITY;
const unitMinutes = { sec: 1 / 60, min: 1, hr: 60, day: 1440 };

/** Use the same upper end for the row and Fastest. Never infer hours from a weekday or an average. */
export function deliveryWindow(label: string | null | undefined): Timing | null {
  if (!label) return null;
  const text = label.trim().toLowerCase();
  if (!text || /[~≈]|\b(?:by|about|around|roughly|estimated?|approx\w*|average|typical\w*|usually|varies|depends|unknown|from|at least|more than|starting|as fast as)\b|\d\s*\+/.test(text)) return null;
  const raw = text.replace(/\([^)]*\)/g, " ").replace(/\s+/g, " ").trim();
  // Amount-specific estimates can span more than one unit. Sort on the
  // whole interval, never just the final "15 min" in "1 hr 15 min".
  const duration = raw.match(/^(?:(\d+) days? )?(\d+) hrs?(?: (\d+) min)?$/);
  if (duration) {
    const minutes = Number(duration[1] ?? 0) * 1440 + Number(duration[2]) * 60 + Number(duration[3] ?? 0);
    if (minutes > 0 && Number.isSafeInteger(minutes)) return { label: raw, minutes };
  }
  // The last number of a range carries the unit, including mixed windows such as
  // "Minutes (Express) to 3–5 business days". Do not parse cutoffs or fee thresholds.
  const match = raw.replace(/ to settle$/, "").match(/(?:^|\s|[-–—])(\d+(?:\.\d+)?)\s*(?:(business|working|banking)[ -])?(seconds?|secs?|minutes?|mins?|hours?|hrs?|h|days?)\b(?:\s+(?:after|following|once|upon|for|via|when|on|if|depending)\b.*)?[.]?$/);
  if (match) {
    const n = Number(match[1]);
    if (!Number.isFinite(n) || n <= 0) return null;
    const word = match[3]!;
    const unit = word.startsWith("s") ? "sec" : word.startsWith("m") ? "min" : word.startsWith("h") ? "hr" : "day";
    const suffix = (match[2] ? match[2] + " " : "") + unit + (n !== 1 && (unit === "hr" || unit === "day") ? "s" : "");
    const range = /\b(?:to|within|up to|under)\b|[\d\s][-–—]\s*\d/.test(raw);
    return { label: (range ? "Up to " : "") + n + " " + suffix, minutes: n * unitMinutes[unit] };
  }
  const offset = raw.match(/^[td]\+(\d+)(?: settlement| business days?)?$/);
  if (offset) {
    const days = Number(offset[1]);
    return { label: days ? days + " business day" + (days === 1 ? "" : "s") : "Same day", minutes: days * 1440 || 1440 };
  }
  const day = raw.match(/\b(same|next)[ -](?:(business|working|banking)[ -])?day$/);
  if (day) return { label: (day[1] === "next" ? "Next " : "Same ") + (day[2] ? day[2] + " " : "") + "day", minutes: 1440 };
  if (raw === "today") return { label: "Same day", minutes: 1440 };
  if (raw === "same hour") return { label: "Same hour", minutes: 60 };
  if (/^(?:24\/7(?:\/365)? )?(?:instant|immediate(?:ly)?|real[ -]?time)$/.test(raw)) return { label: "Instant", minutes: 0 };
  if (/^(?:(?:in|within) )?seconds?$/.test(raw)) return { label: "Seconds", minutes: 1 };
  if (/^(?:(?:seconds?|instant) to |in |within )?minutes?$/.test(raw)) return { label: "Minutes", minutes: unknown };
  if (/^(?:in |within )?hours?$/.test(raw)) return { label: "Hours", minutes: unknown };
  return null;
}

/** Preserve both ends of a stated range. A deadline or a weekday by itself
 * cannot tell us how many days a bank takes to settle. */
export function deliveryDuration(label?: string | null) {
  const timing = deliveryWindow(label);
  if (!timing || !label) return null;
  const span = label.trim().match(/^(?:within\s+)?(\d+)\s*(?:[-–—]|to)\s*(\d+)\s*((?:(?:business|working|banking) )?(?:days?|hours?|hrs?|h|minutes?|mins?|seconds?|secs?))\b(?: to settle| after\b.*| following\b.*|\s*\([^)]*\))?\.?$/i);
  if (span && Number(span[1]) < Number(span[2])) {
    const units = span[3]!.toLowerCase().replace(/^(?:hours?|h|hrs?)$/, "hrs").replace(/^(?:minutes?|mins?)$/, "min").replace(/^(?:seconds?|secs?)$/, "sec");
    return span[1] + "–" + span[2] + " " + units;
  }
  return timing.label;
}

/** Keep conditions such as “after partner-bank receipt” visible in the expanded quote. */
export function deliverySummary(label?: string | null): string {
  const window = deliveryWindow(label);
  if (!window) return "Check timing";
  const range = label?.trim().match(/^(?:within\s+)?(\d+)\s*[-–—]\s*(\d+)\s*((?:(?:business|working|banking) )?(?:days?|hours?|hrs?|h|minutes?|mins?))\b(.*)$/i);
  if (range) {
    const unit = range[3]!.replace(/^(?:h|hrs?)$/i, "hours");
    return `Within ${range[1]}–${range[2]} ${unit}${range[4]!.replace(/ to settle$/i, "")}`;
  }
  if (label && /^within\s+\d/i.test(label)) return label.replace(/(\d+)\s*(?:h|hrs?)\b/i, (_, n) => n + (n === "1" ? " hour" : " hours"));
  const condition = label?.match(/\s(?:after|following|once|upon|if|when|on)\s.+$/i);
  return window.label + (condition?.[0] ?? "");
}

/** Project the published upper bound from now in the viewer's local calendar.
 * This is an estimate assuming processing starts now. Holidays and cutoffs can vary. */
export function estimatedArrival(label: string | null | undefined, now: Date, detail = ""): string | null {
  const timing = deliveryWindow(label);
  if (!timing || !Number.isFinite(timing.minutes) || timing.minutes > 366 * 1440) return null;
  const business = /\b(?:business|working|banking) days?\b/i.test(label ?? "") ||
    /\bon (?:business|working|banking) days\b/i.test(detail);
  const date = new Date(now);
  const days = timing.minutes / 1440;
  const same = /^(same |[TD]\+0$)/i.test(timing.label);
  if (business && !Number.isInteger(days)) return null;
  if (!same && business) {
    for (let left = days; left > 0;) {
      date.setDate(date.getDate() + 1);
      if (date.getDay() !== 0 && date.getDay() !== 6) left--;
    }
  } else if (!same && /days?$/i.test(timing.label) && Number.isInteger(days)) {
    date.setDate(date.getDate() + days);
  } else if (!same) {
    date.setTime(date.getTime() + timing.minutes * 60_000);
  } else if (business && (date.getDay() === 0 || date.getDay() === 6)) {
    return null;
  }
  return date.toLocaleDateString("en-GB", {
    day: "numeric", month: "short", year: date.getFullYear() === now.getFullYear() ? undefined : "numeric",
  });
}

export function providerDelivery(row: PriceRow, published?: string | null) {
  const { delivery } = row;
  // A standalone tariff may publish a window for this exact method. Never
  // substitute a generic delivery time from the provider's other products.
  if (row.publishedFeeOnly) return row.basis === "published" ? deliveryDuration(delivery) : null;
  if (row.providerSlug === "ofx" && row.basis === "live_public" && !delivery) return null;
  const publishedWindows = [row.profileAssessment?.payment?.delivery?.label, published];
  // A countdown changes as the clock ticks. Prefer the provider’s published duration.
  const countdown = delivery && /^(?:in\s+\d|today\b)/i.test(delivery.trim());
  const candidates = countdown ? [...publishedWindows, delivery] : [delivery, ...publishedWindows];
  let qualitative: string | null = null;
  for (const label of candidates) {
    if (!label) continue;
    const timing = deliveryWindow(label);
    if (timing && Number.isFinite(timing.minutes)) return label;
    if (timing) qualitative ??= label;
    // An explicitly open-ended duration must not turn into a shorter, generic ceiling.
    if (/\d\s*\+|\bat least\b|\bor more\b/i.test(label)) return null;
  }
  return qualitative;
}
