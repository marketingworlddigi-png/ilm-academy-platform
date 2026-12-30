/* The photographs are served as-is, so a plain <img> is the intended way to show them. */
/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import type { ReactNode } from "react";
import { AUDIENCE_LABEL, AUDIENCE_ORDER, type Audience } from "@/content/academy/courses";
import { POSTERS } from "@/content/academy/posters";
import { PHOTOS, type PhotoKey } from "@/content/banners";
import { PHOTO_CREDITS_SHOWN } from "@/lib/site-routes";
import { ArrowIcon, CheckIcon, ClockIcon, MinusIcon } from "./icons";

// The building blocks the inner pages are made from, in the same style as the home page: white cards with a coloured top bar, icon
// chips, numbered rails, dark checklist panels and framed photographs. Server components only. Every picture here is decorative, so
// the words beside it carry the meaning, and /photo-credits names the photographer of each one.

export type Tone = "teal" | "gold" | "rose" | "plum";

/** The four accent colours. One tone for each kind of learner, each group of courses and each country keeps a page easy to scan. */
export const TONE: Record<Tone, { bar: string; chip: string; soft: string; text: string; ring: string; dot: string }> = {
  teal: { bar: "from-primary to-[#2bb3bf]", chip: "bg-gradient-to-br from-primary to-[#2bb3bf] text-white", soft: "bg-primary/10 text-primary", text: "text-primary", ring: "ring-primary/25", dot: "bg-primary" },
  gold: { bar: "from-gold to-[#e8951a]", chip: "bg-gradient-to-br from-gold to-[#e8951a] text-ink", soft: "bg-gold/20 text-gold-deep", text: "text-gold-deep", ring: "ring-gold/40", dot: "bg-gold" },
  rose: { bar: "from-vermilion to-[#e8607a]", chip: "bg-gradient-to-br from-vermilion to-[#e8607a] text-white", soft: "bg-vermilion/10 text-vermilion", text: "text-vermilion", ring: "ring-vermilion/25", dot: "bg-vermilion" },
  plum: { bar: "from-plum to-[#a04aa8]", chip: "bg-gradient-to-br from-plum to-[#a04aa8] text-white", soft: "bg-plum/10 text-plum", text: "text-plum", ring: "ring-plum/25", dot: "bg-plum" },
};

export const AUDIENCE_TONE: Record<string, Tone> = { kids: "teal", adults: "gold", sisters: "rose", "new-muslims": "plum" };
export const GROUP_ACCENT: Record<string, Tone> = { reading: "teal", memorizing: "plum", understanding: "gold", faith: "rose" };
/** The big letters on a country. Decoration only: the words beside them name the country. */
export const COUNTRY: Record<string, { code: string; ink: string; tone: Tone }> = {
  usa: { code: "US", ink: "from-primary to-[#2bb3bf]", tone: "teal" },
  uk: { code: "UK", ink: "from-[#c97d0a] to-gold", tone: "gold" },
  canada: { code: "CA", ink: "from-vermilion to-plum", tone: "rose" },
  australia: { code: "AU", ink: "from-plum to-[#a04aa8]", tone: "plum" },
  europe: { code: "EU", ink: "from-primary-dark to-[#2bb3bf]", tone: "teal" },
};

const SHADOW = "shadow-[0_22px_44px_-28px_rgba(8,50,63,.55)]";

export function IconChip({ tone = "teal", size = "md", children }: { tone?: Tone; size?: "sm" | "md" | "lg"; children: ReactNode }) {
  const box = size === "lg" ? "h-14 w-14 rounded-2xl" : size === "sm" ? "h-9 w-9 rounded-lg" : "h-12 w-12 rounded-xl";
  return <span aria-hidden="true" className={`grid shrink-0 place-items-center shadow-md ${box} ${TONE[tone].chip}`}>{children}</span>;
}

/** A white card with a coloured bar along its top edge. */
export function Card({ tone = "teal", children, className = "" }: { tone?: Tone; children: ReactNode; className?: string }) {
  return (
    <div className={`relative overflow-hidden rounded-2xl bg-white p-5 pt-6 ring-1 ring-line sm:p-6 sm:pt-7 ${SHADOW} ${className}`}>
      <span aria-hidden="true" className={`absolute inset-x-0 top-0 h-1.5 bg-gradient-to-r ${TONE[tone].bar}`} />
      {children}
    </div>
  );
}

/** An icon, a title and a few lines, in one card. */
export function FeatureCard({ icon, tone = "teal", title, children, className = "" }: { icon: ReactNode; tone?: Tone; title: ReactNode; children?: ReactNode; className?: string }) {
  return (
    <Card tone={tone} className={className}>
      <IconChip tone={tone}>{icon}</IconChip>
      <h3 className="mt-4 font-display text-xl leading-snug text-primary-dark sm:text-[1.4rem]">{title}</h3>
      {children && <div className="mt-2 leading-relaxed text-ink">{children}</div>}
    </Card>
  );
}

/** A row of short facts in white cards, laid over the lower edge of the page header. */
/** A strip with fewer facts than four fills the row instead of leaving a gap (a course added in the dashboard may leave some blank). */
const FACT_COLS: Record<number, string> = { 1: "lg:grid-cols-1", 2: "lg:grid-cols-2", 3: "lg:grid-cols-3", 4: "lg:grid-cols-4", 5: "lg:grid-cols-2 xl:grid-cols-5" };

export function FactStrip({ facts }: { facts: { icon: ReactNode; tone: Tone; label: string; value: ReactNode }[] }) {
  return (
    <section aria-label="At a glance" className="relative z-10 -mt-8 sm:-mt-10">
      <div className="mx-auto max-w-6xl px-5 pb-10 sm:pb-14">
        <dl className={`grid gap-3.5 sm:grid-cols-2 lg:gap-5 ${FACT_COLS[Math.min(Math.max(facts.length, 1), 5)]}`}>
          {facts.map((f) => (
            <div key={f.label} className={`relative flex items-start gap-3.5 overflow-hidden rounded-2xl bg-white p-4 pt-5 ring-1 ring-line sm:p-5 sm:pt-6 ${SHADOW} ${facts.length === 5 ? "sm:max-xl:last:col-span-2" : ""}`}>
              <span aria-hidden="true" className={`absolute inset-x-0 top-0 h-1.5 bg-gradient-to-r ${TONE[f.tone].bar}`} />
              <IconChip tone={f.tone} size="sm">{f.icon}</IconChip>
              <div className="min-w-0">
                <dt className="text-xs font-semibold uppercase tracking-[0.18em] text-gold-deep">{f.label}</dt>
                <dd className="mt-1 font-semibold leading-snug text-primary-dark">{f.value}</dd>
              </div>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}

/** A list with a round tick on each line. `ink` suits a gold panel, `light` a dark one. */
export function TickList({ items, tone = "teal", className = "" }: { items: ReactNode[]; tone?: "teal" | "ink" | "light"; className?: string }) {
  const chip = tone === "ink" ? "bg-ink text-gold" : tone === "light" ? "bg-gold text-ink" : "bg-primary text-white";
  return (
    <ul className={`space-y-3 ${className}`}>
      {items.map((it, i) => (
        <li key={i} className={`flex gap-3 leading-relaxed ${tone === "light" ? "text-white/85" : "text-ink"}`}>
          <span aria-hidden="true" className={`mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full ${chip}`}><CheckIcon className="h-3.5 w-3.5" /></span>
          <span>{it}</span>
        </li>
      ))}
    </ul>
  );
}

/** A list of things we do not do, each with a small minus in place of the tick. */
export function MinusList({ items, className = "" }: { items: ReactNode[]; className?: string }) {
  return (
    <ul className={`space-y-3 ${className}`}>
      {items.map((it, i) => (
        <li key={i} className="flex gap-3 leading-relaxed text-ink">
          <span aria-hidden="true" className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full bg-line text-gold-deep"><MinusIcon className="h-3.5 w-3.5" /></span>
          <span>{it}</span>
        </li>
      ))}
    </ul>
  );
}

/** The dark lapis panel with numbered gold steps. `count` sets a large number beside the heading. */
export function ChecklistPanel({ heading, count, items, children, className = "" }: { heading: ReactNode; count?: number; items: string[]; children?: ReactNode; className?: string }) {
  return (
    <div className={`khatam relative overflow-hidden rounded-3xl p-6 text-white shadow-[0_34px_60px_-34px_rgba(8,50,63,.8)] sm:p-9 ${className}`}>
      <div className="flex items-center gap-4 sm:gap-5">
        {count !== undefined && <span className="gold-shimmer font-display text-7xl leading-none sm:text-8xl">{count}</span>}
        <h3 className="font-display text-2xl leading-tight text-white sm:text-[1.7rem]">{heading}</h3>
      </div>
      <ol className="mt-7 space-y-5">
        {items.map((v, i) => (
          <li key={v} className="relative flex gap-4">
            {i < items.length - 1 && <span aria-hidden="true" className="absolute start-[0.9rem] top-9 -bottom-5 w-px bg-gradient-to-b from-gold/70 to-gold/10" />}
            <span aria-hidden="true" className="grid h-[1.85rem] w-[1.85rem] shrink-0 place-items-center rounded-full border border-gold/70 bg-gold/15 text-sm font-semibold text-gold">{i + 1}</span>
            <span className="leading-relaxed text-white/85">{v}</span>
          </li>
        ))}
      </ol>
      {children}
    </div>
  );
}

/** Numbered steps on a vertical rail, each in its own card. */
export function Rail({ steps }: { steps: { h: string; p: ReactNode }[] }) {
  return (
    <ol className="relative space-y-5">
      <span aria-hidden="true" className="absolute start-6 top-6 bottom-6 w-0.5 bg-gradient-to-b from-gold via-gold/40 to-gold/10" />
      {steps.map((s, i) => (
        <li key={s.h} className="relative ps-[4.25rem]">
          <span aria-hidden="true" className="absolute start-0 top-3 grid h-12 w-12 place-items-center rounded-full bg-primary-dark font-display text-xl text-gold shadow-[0_0_0_5px_rgba(245,166,35,.25),0_10px_20px_-8px_rgba(8,50,63,.6)]">{i + 1}</span>
          <div className="rounded-2xl bg-white p-5 ring-1 ring-line shadow-sm transition-shadow duration-200 hover:shadow-md sm:p-6">
            <h3 className="font-display text-xl text-primary-dark sm:text-2xl">{s.h}</h3>
            <p className="mt-2 leading-relaxed text-ink">{s.p}</p>
          </div>
        </li>
      ))}
    </ol>
  );
}

/** A tinted box with a coloured bar down one side, for a note that should not be missed. */
export function Callout({ icon, tone = "gold", title, children, className = "" }: { icon: ReactNode; tone?: Tone; title?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <aside className={`relative flex gap-4 overflow-hidden rounded-2xl bg-white p-5 ps-6 ring-1 ring-line shadow-sm sm:p-6 sm:ps-7 ${className}`}>
      <span aria-hidden="true" className={`absolute inset-y-0 start-0 w-1.5 bg-gradient-to-b ${TONE[tone].bar}`} />
      <IconChip tone={tone} size="sm">{icon}</IconChip>
      <div className="min-w-0">
        {title && <p className="font-display text-lg text-primary-dark">{title}</p>}
        <div className={`leading-relaxed text-ink ${title ? "mt-1" : ""}`}>{children}</div>
      </div>
    </aside>
  );
}

/** A credited photograph in a rounded frame. `arch` shapes the top like a mihrab. The picture is decorative; the caption names what it shows. */
export function PhotoFrame({ photo, pos, aspect = "aspect-[4/3]", arch = false, caption, className = "", children }: {
  photo: PhotoKey; pos?: string; aspect?: string; arch?: boolean; caption?: boolean; className?: string; children?: ReactNode;
}) {
  const p = PHOTOS[photo];
  return (
    <figure className={className}>
      <div className={`relative isolate overflow-hidden bg-line shadow-[0_34px_60px_-36px_rgba(8,50,63,.7)] ring-1 ring-line ${aspect} ${arch ? "rounded-t-[999px] rounded-b-3xl" : "rounded-3xl"}`} style={{ backgroundColor: p.bg }}>
        <img
          src={`/images/banners/${p.slug}-960.webp`} srcSet={`/images/banners/${p.slug}-960.webp 960w, /images/banners/${p.slug}-1920.webp ${p.w}w`}
          sizes="(min-width: 1024px) 40vw, 100vw" width={p.w} height={p.h} alt="" loading="lazy" decoding="async"
          className="absolute inset-0 -z-10 h-full w-full object-cover" style={{ objectPosition: pos ?? p.pos }} />
        <span aria-hidden="true" className="absolute inset-0 bg-[linear-gradient(to_top,rgba(4,26,34,0.55),transparent_55%)]" />
        {children}
      </div>
      {caption && (
        // With the credits page off (PHOTO_CREDITS_SHOWN in lib/site-routes.ts) the line under the picture is read aloud only, like the hero's.
        <figcaption className={PHOTO_CREDITS_SHOWN ? "mt-2.5 text-xs leading-relaxed text-muted" : "sr-only"}>
          Photograph: {p.caption}.{PHOTO_CREDITS_SHOWN && <> <Link href="/photo-credits" className="underline underline-offset-4 hover:text-primary">Credits</Link></>}
        </figcaption>
      )}
    </figure>
  );
}

/** A dark band with a photograph faded behind it, for one short line or a pair of calls to action. */
export function PhotoBand({ photo, label, children, className = "" }: { photo: PhotoKey; label?: string; children: ReactNode; className?: string }) {
  const p = PHOTOS[photo];
  return (
    <section aria-label={label} className={`khatam relative isolate overflow-hidden text-white ${className}`}>
      <img
        src={`/images/banners/${p.slug}-1920.webp`} srcSet={`/images/banners/${p.slug}-960.webp 960w, /images/banners/${p.slug}-1920.webp ${p.w}w`} sizes="100vw"
        width={p.w} height={p.h} alt="" loading="lazy" decoding="async" className="absolute inset-0 -z-10 h-full w-full object-cover opacity-30" style={{ objectPosition: p.pos }} />
      <span aria-hidden="true" className="absolute inset-0 -z-10 bg-[linear-gradient(to_right,rgba(4,26,34,0.88),rgba(4,26,34,0.5))]" />
      <div className="mx-auto max-w-6xl px-5 py-14 sm:py-20">{children}</div>
    </section>
  );
}

/** The photograph that belongs to a course, as a plain filled box (the caller sets its size). */
export function CoursePhoto({ slug, poster: own, className = "" }: { slug: string; poster?: { photo: PhotoKey; pos: string }; className?: string }) {
  const poster = own ?? POSTERS[slug];
  if (!poster) return <span aria-hidden="true" className={`block bg-primary-dark ${className}`} />;
  const p = PHOTOS[poster.photo];
  return (
    <span aria-hidden="true" className={`relative block overflow-hidden ${className}`} style={{ backgroundColor: p.bg }}>
      <img src={`/images/banners/${p.slug}-960.webp`} width={p.w} height={p.h} alt="" loading="lazy" decoding="async" className="absolute inset-0 h-full w-full object-cover" style={{ objectPosition: poster.pos }} />
    </span>
  );
}

/** Any photograph from the set as a plain filled box (the caller sets its size and any rounding). */
export function PhotoFill({ photo, pos, className = "" }: { photo: PhotoKey; pos?: string; className?: string }) {
  const p = PHOTOS[photo];
  return (
    <span aria-hidden="true" className={`relative block overflow-hidden ${className}`} style={{ backgroundColor: p.bg }}>
      <img src={`/images/banners/${p.slug}-960.webp`} width={p.w} height={p.h} alt="" loading="lazy" decoding="async" className="absolute inset-0 h-full w-full object-cover" style={{ objectPosition: pos ?? p.pos }} />
    </span>
  );
}

/** A coloured link tile with an icon, for the next page a visitor may want. */
export function TileLink({ href, tone = "teal", icon, title, note }: { href: string; tone?: Tone; icon: ReactNode; title: ReactNode; note?: ReactNode }) {
  return (
    <Link href={href} className={`group relative flex h-full items-start gap-4 overflow-hidden rounded-2xl bg-white p-5 pt-6 ring-1 ring-line transition duration-300 hover:-translate-y-1 hover:shadow-[0_30px_50px_-30px_rgba(8,50,63,.6)] ${SHADOW}`}>
      <span aria-hidden="true" className={`absolute inset-x-0 top-0 h-1.5 bg-gradient-to-r ${TONE[tone].bar}`} />
      <IconChip tone={tone}>{icon}</IconChip>
      <span className="min-w-0 flex-1">
        <span className="block font-display text-2xl leading-snug text-primary-dark">{title}</span>
        {note && <span className="mt-1.5 block text-base leading-relaxed text-muted sm:text-lg">{note}</span>}
        <span className="mt-3 flex items-center gap-2 text-base font-semibold text-primary group-hover:text-primary-dark sm:text-lg">
          Read more <ArrowIcon className="h-5 w-5 transition-transform duration-200 group-hover:translate-x-1" />
        </span>
      </span>
    </Link>
  );
}

/** The card that holds a form: a coloured bar, a heading, then the fields. */
export function FormCard({ title, lead, children, id }: { title: string; lead?: string; children: ReactNode; id?: string }) {
  return (
    <div id={id} className="relative overflow-hidden rounded-3xl bg-paper p-5 pt-8 shadow-[0_34px_64px_-36px_rgba(8,50,63,.6)] ring-1 ring-line sm:p-9 sm:pt-11">
      <span aria-hidden="true" className="absolute inset-x-0 top-0 h-2 bg-gradient-to-r from-primary via-gold to-vermilion" />
      <h2 className="font-display text-2xl text-primary-dark sm:text-3xl">{title}</h2>
      {lead && <p className="mt-2 leading-relaxed text-muted">{lead}</p>}
      <div className="mt-6">{children}</div>
    </div>
  );
}

/** A small round label, for a fact that sits beside a heading. */
export function Pill({ children, tone = "teal" }: { children: ReactNode; tone?: Tone }) {
  return <span className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold tracking-wide ${TONE[tone].soft}`}>{children}</span>;
}

const AUDIENCE_PILL: Record<Audience, Tone> = { kids: "gold", men: "teal", women: "plum" };

/**
 * Who a course is for, as small tags: Kids, Men, Women, in that order, in any mix. Give `minutes` to end the row with a quiet
 * lesson-length tag ("30 min") in a neutral colour, so it never reads as one more kind of learner. Says nothing when there is nothing to show.
 */
export function AudienceTags({ who, minutes, className = "" }: { who: readonly Audience[]; minutes?: number; className?: string }) {
  const have = AUDIENCE_ORDER.filter((a) => who.includes(a));
  if (have.length === 0 && !minutes) return null;
  return (
    <ul aria-label={minutes ? "Who this course is for and how long a lesson is" : "Who this course is for"} className={`flex flex-wrap gap-2 ${className}`}>
      {have.map((a) => <li key={a}><Pill tone={AUDIENCE_PILL[a]}>{AUDIENCE_LABEL[a]}</Pill></li>)}
      {minutes ? (
        <li>
          <span className="inline-block rounded-full bg-paper-2 px-3 py-1 text-xs font-semibold tracking-wide text-ink-soft ring-1 ring-line">
            <ClockIcon className="me-1.5 inline h-3.5 w-3.5 align-[-0.2em]" />{minutes} min
          </span>
        </li>
      ) : null}
    </ul>
  );
}

/** The links on the left of a long page: where each part starts. Sticks on wide screens and scrolls sideways nowhere. */
export function TocNav({ title = "On this page", items }: { title?: string; items: { id: string; label: string }[] }) {
  return (
    <nav aria-label={title} className="lg:sticky lg:top-28 lg:self-start">
      <p className="text-xs font-semibold uppercase tracking-[0.22em] text-gold-deep">{title}</p>
      <ol className="mt-4 space-y-1 border-s border-line text-sm">
        {items.map((it, i) => (
          <li key={it.id}>
            <a href={`#${it.id}`} className="-ms-px flex gap-3 border-s-2 border-transparent py-2 ps-4 text-muted transition-colors hover:border-gold hover:text-ink">
              <span aria-hidden="true" className="font-display text-vermilion">{i + 1}</span>{it.label}
            </a>
          </li>
        ))}
      </ol>
    </nav>
  );
}

/** An example week, shown so a family can picture the rhythm. It is labelled as an example because it is not a real student. */
export const WEEK: { day: string; what: string; note: string; lesson?: boolean }[] = [
  { day: "Mon", what: "Lesson", note: "30 minutes with the teacher", lesson: true },
  { day: "Tue", what: "Practice", note: "Read the page aloud, ten minutes" },
  { day: "Wed", what: "Lesson", note: "30 minutes, and a written note after", lesson: true },
  { day: "Thu", what: "Practice", note: "Read it again to a parent" },
  { day: "Fri", what: "Lesson", note: "30 minutes", lesson: true },
  { day: "Sat", what: "Lesson", note: "30 minutes, at a weekend time", lesson: true },
  { day: "Sun", what: "Rest", note: "Nothing set" },
];

export function ExampleWeek({ className = "mt-8" }: { className?: string }) {
  return (
    <figure className={`rounded-2xl border border-line bg-paper p-5 shadow-sm sm:p-6 ${className}`}>
      <figcaption className="text-xs font-semibold uppercase tracking-[0.2em] text-gold-deep">An example week</figcaption>
      <ol className="mt-4 divide-y divide-line">
        {WEEK.map((d) => (
          <li key={d.day} className="grid grid-cols-[3rem_1fr] items-baseline gap-3 py-2.5">
            <span className="font-semibold text-muted">{d.day}</span>
            <span>
              <span className={d.lesson ? "font-semibold text-primary" : "font-semibold text-ink"}>{d.what}</span>
              <span className="block text-sm text-muted">{d.note}</span>
            </span>
          </li>
        ))}
      </ol>
      <p className="mt-4 text-sm leading-relaxed text-muted">
        Only an example: four lessons a week for a nine-year-old learning to read. Your real days and times are set with you.
      </p>
    </figure>
  );
}
