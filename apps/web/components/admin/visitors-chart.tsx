import type { VisitDay } from "../../lib/visits";

const shortDay = (day: string) => new Date(`${day}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
const number = (n: number) => n.toLocaleString("en-US");

/** The next 1, 2 or 5 times a power of ten, so the axis ends on a round number. */
export function roundUp(value: number): number {
  const step = 10 ** Math.floor(Math.log10(Math.max(value, 1)));
  return [1, 2, 5, 10].map((times) => times * step).find((top) => top >= value)!;
}

/** Visitors for each of the days given (newest first, as the report has them), drawn oldest to newest. */
export function VisitorsChart({ days }: { days: VisitDay[] }) {
  const ordered = [...days].reverse();
  const peak = Math.max(0, ...ordered.map((d) => d.visitors));
  const top = roundUp(peak);
  const ticks = top % 2 === 0 ? [top, top / 2, 0] : [top, 0];
  const peakAt = ordered.findIndex((d) => d.visitors === peak);
  const last = ordered.length - 1;
  const percent = (value: number) => `${(value / top) * 100}%`;
  // Tooltips and labels near an edge open inwards, so they stay on the card.
  const anchor = (i: number) => (i < 5 ? "left-0" : i > last - 5 ? "right-0" : "left-1/2 -translate-x-1/2");

  return (
    <figure className="flex flex-col gap-2 pl-10 pt-6">
      <div className="relative h-44">
        {ticks.map((tick) => (
          <div key={tick} aria-hidden className="absolute inset-x-0 border-t border-[var(--color-line)]" style={{ bottom: percent(tick) }}>
            <span className="tabular absolute -left-2 top-0 -translate-x-full -translate-y-1/2 text-[11px] text-[var(--color-faint)]">{number(tick)}</span>
          </div>
        ))}
        <ol className="absolute inset-0 flex items-stretch gap-[2px]" aria-label="Visitors per day">
          {ordered.map((d, i) => (
            <li
              key={d.day}
              tabIndex={d.visitors ? 0 : undefined}
              aria-label={`${shortDay(d.day)}: ${number(d.visitors)} visitors, ${number(d.views)} pages`}
              className="group relative flex min-w-0 flex-1 items-end justify-center outline-none"
            >
              {d.visitors ? (
                <>
                  <span data-bar className="w-full max-w-5 rounded-t-[4px] bg-[var(--color-orange-deep)] group-hover:opacity-75 group-focus-visible:opacity-75" style={{ height: `max(${percent(d.visitors)}, 2px)` }} />
                  {i === peakAt ? <span aria-hidden className={`tabular absolute whitespace-nowrap pb-1 text-[11px] font-semibold ${anchor(i)}`} style={{ bottom: percent(d.visitors) }}>{number(d.visitors)}</span> : null}
                </>
              ) : null}
              <span aria-hidden className={`pointer-events-none absolute z-10 mb-1 hidden whitespace-nowrap rounded-md bg-[var(--color-ink)] px-2 py-1 text-[12px] text-white group-hover:block group-focus-visible:block ${anchor(i)}`} style={{ bottom: percent(Math.min(d.visitors, top * 0.8)) }}>
                {shortDay(d.day)} · {number(d.visitors)} visitors · {number(d.views)} pages
              </span>
            </li>
          ))}
        </ol>
      </div>
      <div aria-hidden className="flex gap-[2px] text-[11px] text-[var(--color-faint)]">
        {ordered.map((d, i) => (
          <span key={d.day} className={`flex min-w-0 flex-1 whitespace-nowrap ${i === last ? "justify-end" : "justify-center"}`}>
            {(last - i) % 7 === 0 ? shortDay(d.day) : ""}
          </span>
        ))}
      </div>
    </figure>
  );
}
