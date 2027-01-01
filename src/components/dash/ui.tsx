import Link from "next/link";
import type { ReactNode } from "react";
import { GuideActions } from "./guide-actions";
import { Icon, type IconName } from "./icons";
import { fmtDayShort } from "@/modules/academy-platform/format";
import type { SeriesPoint } from "@/modules/academy-platform/types";

// Small display pieces shared by every dashboard page, so they read as one product.

export type Tone = "ok" | "info" | "warn" | "bad" | "neutral" | "gold";

const PILL: Record<Tone, string> = {
  ok: "bg-[#e1f2e8] text-[#14623a]",
  info: "bg-[#dff0f3] text-primary-dark",
  warn: "bg-[#fdefd0] text-gold-deep",
  bad: "bg-[#fbe3df] text-danger",
  neutral: "bg-paper-2 text-ink-soft",
  gold: "bg-gold text-ink",
};

export function Pill({ tone = "neutral", children }: { tone?: Tone; children: ReactNode }) {
  return <span className={`inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-[0.74rem] font-semibold leading-5 ${PILL[tone]}`}>{children}</span>;
}

/** The main element of a dashboard page. */
export function Page({ children, narrow = false }: { children: ReactNode; narrow?: boolean }) {
  return <main className={`mx-auto w-full px-4 py-6 sm:px-6 lg:px-9 lg:py-10 ${narrow ? "max-w-4xl" : "max-w-[88rem]"}`}>{children}</main>;
}

export function PageHead({ kicker, title, intro, actions }: { kicker?: string; title: string; intro?: ReactNode; actions?: ReactNode }) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-3 lg:mb-8">
      <div className="min-w-0 max-w-3xl">
        {kicker && <p className="text-[0.74rem] font-bold uppercase tracking-[0.16em] text-gold-deep">{kicker}</p>}
        <h1 className="font-display text-[1.7rem] leading-[1.1] text-primary-dark sm:text-[2rem]">{title}</h1>
        {intro && <div className="mt-2 text-[0.97rem] leading-relaxed text-ink-soft">{intro}</div>}
      </div>
      <GuideActions>{actions}</GuideActions>
    </header>
  );
}

export function Panel({ title, hint, action, children, className = "", flush = false, id }: {
  title?: string; hint?: string; action?: ReactNode; children: ReactNode; className?: string; flush?: boolean; id?: string;
}) {
  return (
    <section id={id} className={`rounded-2xl border border-line bg-sheet shadow-[0_1px_0_rgba(8,50,63,0.04)] ${className}`}>
      {(title || action) && (
        <div className="flex flex-wrap items-start justify-between gap-2 px-5 pt-5 sm:px-6 sm:pt-6">
          <div className="min-w-0">
            {title && <h2 className="font-display text-[1.25rem] leading-tight text-primary-dark">{title}</h2>}
            {hint && <p className="mt-0.5 text-[0.88rem] text-ink-soft">{hint}</p>}
          </div>
          {action}
        </div>
      )}
      <div className={flush ? "mt-3" : "p-5 pt-4 sm:px-6 sm:pb-6"}>{children}</div>
    </section>
  );
}

export function Stat({ label, value, hint, icon, href, tone = "neutral" }: {
  label: string; value: ReactNode; hint?: ReactNode; icon: IconName; href?: string; tone?: Tone;
}) {
  const body = (
    <>
      <span className="flex items-center justify-between gap-2">
        <span className="text-[0.86rem] font-semibold text-ink-soft">{label}</span>
        <span className={`grid h-8 w-8 place-items-center rounded-lg ${tone === "warn" ? "bg-[#fdefd0] text-gold-deep" : tone === "bad" ? "bg-[#fbe3df] text-danger" : "bg-[#dff0f3] text-primary"}`}><Icon name={icon} className="h-4 w-4" /></span>
      </span>
      <span className="mt-2 block font-display text-[2rem] leading-none text-primary-dark">{value}</span>
      {hint && <span className="mt-1.5 block text-[0.84rem] text-ink-soft">{hint}</span>}
    </>
  );
  const cls = "block rounded-2xl border border-line bg-sheet p-4 shadow-[0_1px_0_rgba(8,50,63,0.04)] sm:p-5";
  return href ? <Link href={href} className={`${cls} transition-colors hover:border-primary/50`}>{body}</Link> : <div className={cls}>{body}</div>;
}

export function Empty({ icon = "inbox", title, children, action }: { icon?: IconName; title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="rounded-2xl border border-dashed border-line px-6 py-10 text-center">
      <span className="mx-auto grid h-11 w-11 place-items-center rounded-full bg-paper-2 text-primary"><Icon name={icon} className="h-5 w-5" /></span>
      <p className="mt-3 font-display text-[1.2rem] text-primary-dark">{title}</p>
      {children && <p className="mx-auto mt-1 max-w-md text-[0.92rem] text-ink-soft">{children}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

/** A usage bar: "3 of 10 courses". A null max means no limit on the plan. */
export function Meter({ label, used, max }: { label: string; used: number; max: number | null }) {
  const pct = max ? Math.min(100, Math.round((used / max) * 100)) : 0;
  const near = !!max && used / max >= 0.85;
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2 text-[0.88rem]">
        <span className="font-semibold">{label}</span>
        <span className="text-ink-soft">{used.toLocaleString("en-PK")} of {max ? max.toLocaleString("en-PK") : "unlimited"}</span>
      </div>
      <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-paper-2" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={max ?? undefined} aria-valuenow={used}>
        <div className={`h-full rounded-full ${near ? "bg-gold-deep" : "bg-primary"}`} style={{ width: `${max ? Math.max(pct, used ? 3 : 0) : used ? 8 : 0}%` }} />
      </div>
    </div>
  );
}

/**
 * Daily counts as bars, one colour, with a quiet gridline and the first, middle and last dates underneath.
 * The figures are also given to screen readers as text, so the chart is never the only way to read them.
 */
export function BarSeries({ points, label, unit }: { points: SeriesPoint[]; label: string; unit: string }) {
  if (!points.length) return null;
  const max = Math.max(1, ...points.map((p) => p.n));
  const total = points.reduce((s, p) => s + p.n, 0);
  const W = 600, H = 150, pad = 4, gap = 3;
  const bw = (W - pad * 2 - gap * (points.length - 1)) / points.length;
  const mid = points[Math.floor(points.length / 2)];
  return (
    <figure>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${label}: ${total} ${unit} in ${points.length} days`} className="h-auto w-full">
        {[0.5, 1].map((f) => <line key={f} x1="0" x2={W} y1={H - 18 - (H - 30) * f} y2={H - 18 - (H - 30) * f} stroke="var(--line)" strokeWidth="1" />)}
        <line x1="0" x2={W} y1={H - 18} y2={H - 18} stroke="var(--line)" strokeWidth="1.5" />
        {points.map((p, i) => {
          const h = p.n ? Math.max(3, ((H - 30) * p.n) / max) : 0;
          return <rect key={p.day} x={pad + i * (bw + gap)} y={H - 18 - h} width={bw} height={h} rx="2" fill="var(--primary)" opacity={p.n ? 1 : 0}><title>{`${fmtDayShort(p.day)}: ${p.n} ${unit}`}</title></rect>;
        })}
      </svg>
      <figcaption className="mt-1 flex justify-between text-[0.78rem] text-ink-soft">
        <span>{fmtDayShort(points[0].day)}</span><span>{fmtDayShort(mid.day)}</span><span>{fmtDayShort(points[points.length - 1].day)}</span>
      </figcaption>
    </figure>
  );
}

/** A row of label/value facts: used for details and billing summaries. */
export function Facts({ rows }: { rows: [string, ReactNode][] }) {
  return (
    <dl className="divide-y divide-line text-[0.94rem]">
      {rows.map(([k, v]) => (
        <div key={k} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 py-2.5 first:pt-0 last:pb-0">
          <dt className="text-ink-soft">{k}</dt><dd className="min-w-0 text-end font-medium">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Head cells and body cells for the dashboard tables, so every table has the same density and header style. */
export const TH = "px-4 py-2.5 text-start text-[0.74rem] font-bold uppercase tracking-[0.1em] text-ink-soft";
export const TD = "px-4 py-3 align-top";

// ---- The top of a home dashboard: one dark band with the greeting, a line on what matters today and the figures to act on.

/** Button styles for use on the dark band. The page-wide focus ring is teal, so it is swapped for white here. */
export const HERO_PRIMARY = "inline-flex items-center gap-2 rounded-full bg-gold px-5 py-2.5 text-[0.94rem] font-bold text-ink transition-colors hover:bg-[#f1d27f] focus-visible:!outline-white";
export const HERO_GHOST = "inline-flex items-center gap-2 rounded-full border border-white/35 px-5 py-2.5 text-[0.94rem] font-semibold text-white transition-colors hover:bg-white/10 focus-visible:!outline-white";

export type HeroFigure = { label: string; value: ReactNode; hint?: string; href?: string; tone?: "neutral" | "warn" };

const HERO_COLS: Record<number, string> = { 1: "grid-cols-1", 2: "grid-cols-2", 3: "grid-cols-2 lg:grid-cols-3", 4: "grid-cols-2 lg:grid-cols-4" };

export function Hero({ kicker, title, lead, actions, figures = [] }: {
  kicker: string; title: string; lead?: ReactNode; actions?: ReactNode; figures?: HeroFigure[];
}) {
  const shown = figures.slice(0, 4);
  return (
    <section aria-label={title} className="relative mb-6 overflow-hidden rounded-3xl bg-primary-dark text-white shadow-[0_22px_44px_-28px_rgba(8,50,63,0.85)] lg:mb-8">
      <div aria-hidden="true" className="pointer-events-none absolute -end-24 -top-28 h-80 w-80 rounded-full bg-primary/45 blur-3xl" />
      <div aria-hidden="true" className="pointer-events-none absolute -bottom-32 start-1/3 h-72 w-72 rounded-full bg-gold/15 blur-3xl" />
      <div className="relative px-5 pb-6 pt-7 sm:px-8 sm:pt-9 lg:px-10">
        <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-5">
          <div className="min-w-0 max-w-3xl">
            <p className="text-[0.8rem] font-bold uppercase tracking-[0.16em] text-gold">{kicker}</p>
            <h1 className="mt-1 font-display text-[1.9rem] leading-[1.05] text-white sm:text-[2.4rem]">{title}</h1>
            {lead && <p className="mt-3 max-w-2xl text-[0.98rem] leading-relaxed text-white/80">{lead}</p>}
          </div>
          {actions && <div className="flex flex-wrap items-center gap-3">{actions}</div>}
        </div>
        {shown.length > 0 && (
          <ul className={`mt-7 grid gap-px overflow-hidden rounded-2xl bg-white/15 ${HERO_COLS[shown.length]}`}>
            {shown.map((f) => {
              const inner = (
                <>
                  <span className="block text-[0.88rem] font-semibold text-white/75">{f.label}</span>
                  <span className={`mt-1 block font-display text-[1.7rem] leading-none sm:text-[2rem] ${f.tone === "warn" ? "text-gold" : "text-white"}`}>{f.value}</span>
                  {f.hint && <span className="mt-1.5 block text-[0.84rem] text-white/70">{f.hint}</span>}
                </>
              );
              const cell = "block h-full bg-primary-dark/80 p-4 sm:p-5";
              return (
                <li key={f.label}>
                  {f.href
                    ? <Link href={f.href} className={`${cell} transition-colors hover:bg-white/10 focus-visible:!outline-white`}>{inner}</Link>
                    : <div className={cell}>{inner}</div>}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}

/** A row of large shortcuts to the things done most often: icon on top, what it does underneath. */
export function QuickTiles({ label, items }: { label: string; items: { href: string; label: string; hint: string; icon: IconName }[] }) {
  const cols = items.length >= 5 ? "sm:grid-cols-3 xl:grid-cols-5" : items.length === 4 ? "sm:grid-cols-4" : "sm:grid-cols-3";
  return (
    <nav aria-label={label} className={`mb-6 grid grid-cols-2 gap-3 max-sm:[&>:last-child:nth-child(odd)]:col-span-2 lg:mb-8 ${cols}`}>
      {items.map((i) => (
        <Link key={i.href + i.label} href={i.href} className="group flex flex-col gap-2 rounded-2xl border border-line bg-sheet p-4 shadow-[0_1px_0_rgba(8,50,63,0.04)] transition hover:-translate-y-0.5 hover:border-primary/50 hover:shadow-md sm:p-5">
          <span className="grid h-11 w-11 place-items-center rounded-xl bg-[#dff0f3] text-primary transition-colors group-hover:bg-primary group-hover:text-white"><Icon name={i.icon} className="h-5 w-5" /></span>
          <span className="text-[0.97rem] font-bold leading-snug text-primary-dark">{i.label}</span>
          <span className="text-[0.86rem] leading-snug text-ink-soft">{i.hint}</span>
        </Link>
      ))}
    </nav>
  );
}
