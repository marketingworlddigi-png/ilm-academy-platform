import { niceMax } from "@/modules/academy-platform/insights-labels";

// Quiet charts for the owner's insights: one colour, thin columns with a 4px rounded top, hairline gridlines, a figure on the highest and the
// latest column only, a tip on hover or focus, and always a table of the same numbers underneath for anyone who cannot use the chart.

export type ChartPoint = { label: string; value: number | null; tip: string };

const TIP = "pointer-events-none absolute z-10 hidden whitespace-nowrap rounded-md bg-ink px-2 py-1 text-[0.84rem] font-medium text-white shadow-lg group-hover:block group-focus:block";

export function ColumnChart({ points, ariaLabel, max, format = (n) => n.toLocaleString("en-PK"), partialLast = false, empty = "Nothing to show yet." }: {
  points: ChartPoint[]; ariaLabel: string; max?: number; format?: (n: number) => string; partialLast?: boolean; empty?: string;
}) {
  const peak = Math.max(0, ...points.map((p) => p.value ?? 0));
  if (peak === 0) return <p className="rounded-xl bg-paper-2/60 px-4 py-6 text-center text-[0.9rem] text-ink-soft">{empty}</p>;
  const top = max ?? niceMax(peak);
  const last = points.length - 1;
  const peakAt = points.findIndex((p) => p.value === peak);
  const mid = points[Math.floor(points.length / 2)];
  return (
    <figure>
      <div role="img" aria-label={ariaLabel} className="pl-10">
        <div className="relative mt-6 h-44">
          {[0, top / 2, top].map((t) => (
            <div key={t} className={`absolute inset-x-0 border-t ${t === 0 ? "border-ink-soft/40" : "border-line"}`} style={{ bottom: `${(t / top) * 100}%` }}>
              {Number.isInteger(t) && <span className="absolute -left-10 w-8 -translate-y-1/2 text-end text-[0.84rem] leading-none text-ink-soft">{format(t)}</span>}
            </div>
          ))}
          <div className="absolute inset-0 flex items-end gap-[3px] sm:gap-1.5">
            {points.map((p, i) => {
              const pct = p.value ? Math.min(100, (p.value / top) * 100) : 0;
              const edge = i < 3 ? "left-0" : i > last - 3 ? "right-0" : "left-1/2 -translate-x-1/2";
              return (
                <div key={`${p.label}-${i}`} tabIndex={0} className="group relative flex h-full min-w-0 flex-1 items-end justify-center outline-none">
                  {p.value ? (
                    <span className={`block w-full max-w-6 rounded-t-[4px] transition-colors ${partialLast && i === last ? "bg-primary/55" : "bg-primary"} group-hover:bg-primary-dark group-focus:bg-primary-dark`}
                      style={{ height: `${pct}%`, minHeight: 3 }} />
                  ) : null}
                  {p.value && (i === peakAt || i === last) ? (
                    <span className="absolute left-1/2 -translate-x-1/2 text-[0.84rem] font-semibold leading-none text-ink" style={{ bottom: `calc(${pct}% + 4px)` }}>{format(p.value)}</span>
                  ) : null}
                  <span className={`${TIP} ${edge}`} style={{ bottom: `calc(${pct}% + 20px)` }}>{p.tip}</span>
                </div>
              );
            })}
          </div>
        </div>
        <div className="mt-1.5 flex justify-between text-[0.84rem] text-ink-soft">
          <span>{points[0].label}</span><span>{mid.label}</span><span>{points[last].label}{partialLast ? " (so far)" : ""}</span>
        </div>
      </div>
    </figure>
  );
}

/** The same numbers as a table, closed until asked for. */
export function TableView({ caption, head, rows }: { caption: string; head: string[]; rows: (string | number)[][] }) {
  return (
    <details className="mt-3 text-[0.85rem]">
      <summary className="cursor-pointer font-semibold text-primary">Show the numbers</summary>
      <div className="mt-2 overflow-x-auto">
        <table className="w-full min-w-[16rem] text-start">
          <caption className="sr-only">{caption}</caption>
          <thead><tr className="border-b border-line text-ink-soft">{head.map((h, i) => <th key={h} scope="col" className={`py-1.5 pe-3 font-semibold ${i ? "text-end" : "text-start"}`}>{h}</th>)}</tr></thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i} className="border-b border-line/60 last:border-0">
                {r.map((c, j) => j === 0 ? <th key={j} scope="row" className="py-1.5 pe-3 text-start font-medium">{c}</th> : <td key={j} className="py-1.5 pe-3 text-end tabular-nums">{c}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

export type SplitPart = { label: string; value: number; color: string };

/** One whole split into parts: a thin bar, then every part's name and figure beside a swatch, so colour is never the only clue. */
export function SplitBar({ parts, ariaLabel }: { parts: SplitPart[]; ariaLabel: string }) {
  const total = parts.reduce((n, p) => n + p.value, 0);
  if (total === 0) return null;
  return (
    <div>
      <div role="img" aria-label={`${ariaLabel}: ${parts.filter((p) => p.value).map((p) => `${p.value} ${p.label.toLowerCase()}`).join(", ")}`} className="flex h-2 gap-0.5 overflow-hidden rounded-full">
        {parts.filter((p) => p.value > 0).map((p) => <span key={p.label} className={`block h-full min-w-1 first:rounded-s-full last:rounded-e-full ${p.color}`} style={{ flexGrow: p.value, flexBasis: 0 }} />)}
      </div>
      <ul className="mt-3 space-y-1.5 text-[0.9rem]">
        {parts.map((p) => (
          <li key={p.label} className="flex items-center justify-between gap-3">
            <span className="flex min-w-0 items-center gap-2"><span aria-hidden="true" className={`h-2.5 w-2.5 shrink-0 rounded-full ${p.color}`} /><span className="truncate">{p.label}</span></span>
            <span className="font-semibold tabular-nums">{p.value.toLocaleString("en-PK")}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** A percentage on a track. Green from 80, gold from 60, red below: the figure is always printed beside it. */
export function RateBar({ rate, label }: { rate: number; label: string }) {
  const color = rate >= 80 ? "bg-primary" : rate >= 60 ? "bg-gold-deep" : "bg-danger";
  return (
    <div className="h-2 overflow-hidden rounded-full bg-paper-2" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={rate}>
      <div className={`h-full rounded-full ${color}`} style={{ width: `${Math.max(rate, rate > 0 ? 3 : 0)}%` }} />
    </div>
  );
}
