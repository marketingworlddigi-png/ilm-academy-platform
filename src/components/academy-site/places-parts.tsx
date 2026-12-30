import Link from "next/link";
import { COURSES, whoText } from "@/content/academy/courses";
import { guideBySlug } from "@/content/academy/guides";
import { PLACES, type Place } from "@/content/academy/places";
import { COUNTRY, TileLink, type Tone } from "./blocks";
import { Section, SectionHead } from "./bits";
import { BookIcon, ClockIcon } from "./icons";

// The parts of a country page that are written for that country: who the lessons suit, how they fit the local week, the same lesson
// on every clock, and where to start. Kept apart from landing.tsx so each part can be read, and tested, on its own.

/** Two short paragraphs under the page header, set beside a heading so the page opens like an article and not a grid of cards. */
export function PlaceIntro({ place: p }: { place: Place }) {
  return (
    <Section className="!pt-4 !pb-6 sm:!pt-6 sm:!pb-8">
      <div className="grid gap-6 lg:grid-cols-[0.75fr_1.25fr] lg:gap-14">
        <SectionHead eyebrow="Before you book" title={`Quran lessons for families in ${p.short}`} />
        <div className="space-y-5 text-lg leading-relaxed text-ink">
          {p.intro.map((para) => <p key={para}>{para}</p>)}
        </div>
      </div>
    </Section>
  );
}

/** One lesson time written out for every clock in the country. A real table, so a screen reader hears each place with its time. */
export function SameLessonTable({ place: p }: { place: Place }) {
  const s = p.sameLesson;
  return (
    <div className="mt-12">
      <h3 className="font-display text-2xl leading-snug text-primary-dark sm:text-[1.7rem]">The same lesson on other clocks</h3>
      <p className="mt-2 max-w-3xl text-base leading-relaxed text-ink sm:text-lg">{s.lead}</p>
      <div className="mt-5 overflow-hidden rounded-2xl bg-white ring-1 ring-line shadow-[0_22px_44px_-30px_rgba(8,50,63,.5)]">
        <table className="w-full text-left">
          <caption className="sr-only">{`One lesson time on each clock in ${p.short}`}</caption>
          <thead>
            <tr>
              <th scope="col" className="border-s-4 border-gold bg-primary-dark px-4 py-3 font-display text-lg font-normal text-gold sm:px-5">Where</th>
              <th scope="col" className="w-[44%] bg-primary-dark px-4 py-3 font-display text-lg font-normal text-gold sm:px-5">The same lesson</th>
            </tr>
          </thead>
          <tbody>
            {s.rows.map((r) => (
              <tr key={r.where} className="border-t border-line even:bg-surface/70">
                <th scope="row" className="px-4 py-3.5 align-top text-base font-semibold leading-snug text-primary-dark sm:px-5">{r.where}</th>
                <td className="px-4 py-3.5 align-top text-base leading-snug text-ink sm:px-5">{r.time}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-4 text-base leading-relaxed text-muted sm:text-lg">{s.note}</p>
    </div>
  );
}

/** How lessons fit the week here, as a numbered list with large figures. Reads as an article, not as one more row of cards. */
export function FitList({ place: p }: { place: Place }) {
  const k = COUNTRY[p.slug] ?? COUNTRY.usa;
  return (
    <ol className="divide-y divide-line border-y border-line">
      {p.fit.map((f, i) => (
        <li key={f.h} className="grid grid-cols-[3.25rem_1fr] gap-x-4 py-6 sm:grid-cols-[5rem_1fr] sm:gap-x-6 sm:py-8">
          <span aria-hidden="true" className={`bg-gradient-to-br bg-clip-text font-display text-5xl font-semibold leading-none text-transparent sm:text-6xl ${k.ink}`}>{i + 1}</span>
          <div>
            <h3 className="font-display text-xl leading-snug text-primary-dark sm:text-2xl">{f.h}</h3>
            <p className="mt-2 text-base leading-relaxed text-ink sm:text-lg">{f.p}</p>
          </div>
        </li>
      ))}
    </ol>
  );
}

// Full class names, so the stylesheet builder can see each one. The heading takes one row and the list takes one row per card.
const COLUMN_ROWS: Record<number, string> = { 1: "lg:row-span-2", 2: "lg:row-span-3", 3: "lg:row-span-4", 4: "lg:row-span-5", 5: "lg:row-span-6", 6: "lg:row-span-7" };
const LIST_ROWS: Record<number, string> = { 1: "lg:row-span-1", 2: "lg:row-span-2", 3: "lg:row-span-3", 4: "lg:row-span-4", 5: "lg:row-span-5", 6: "lg:row-span-6" };

/** Courses and guides this country's families read first. Links only: the lists come from the same content as the course and guide pages. */
export function PlaceStart({ place: p }: { place: Place }) {
  const k = COUNTRY[p.slug] ?? COUNTRY.usa;
  const courses = p.start.courses.flatMap((slug) => COURSES.filter((c) => c.slug === slug));
  const guides = p.start.guides.flatMap((slug) => { const g = guideBySlug(slug); return g ? [g] : []; });
  // Both columns share the same rows from the large breakpoint up, so a guide title that wraps to two lines makes its row taller on
  // both sides and the cards stay level. On a phone the columns simply stack.
  const rows = Math.min(6, Math.max(courses.length, guides.length, 1));
  return (
    <Section className="acad-warm">
      <SectionHead eyebrow="Good places to start" title={`Where families in ${p.short} usually begin`} lead="Courses that suit a first few months, and guides worth reading before the trial lesson." />
      <div className="mt-10 grid gap-10 lg:grid-cols-2 lg:gap-x-12 lg:gap-y-4">
        <div className={`${COLUMN_ROWS[rows]} lg:grid lg:grid-rows-subgrid`}>
          <h3 className="font-display text-2xl text-primary-dark sm:text-3xl">Courses to look at first</h3>
          <ul className={`mt-4 flex flex-col gap-4 lg:mt-0 lg:grid lg:grid-rows-subgrid ${LIST_ROWS[rows]}`}>
            {courses.map((c) => (
              <li key={c.slug}>
                <TileLink href={`/courses/${c.slug}`} tone={k.tone} icon={<BookIcon className="h-6 w-6" />} title={c.name} note={whoText(c.who)} />
              </li>
            ))}
          </ul>
        </div>
        <div className={`${COLUMN_ROWS[rows]} lg:grid lg:grid-rows-subgrid`}>
          <h3 className="font-display text-2xl text-primary-dark sm:text-3xl">Guides to read first</h3>
          <ul className={`mt-4 flex flex-col gap-4 lg:mt-0 lg:grid lg:grid-rows-subgrid ${LIST_ROWS[rows]}`}>
            {guides.map((g) => (
              <li key={g.slug}>
                <TileLink href={`/guides/${g.slug}`} tone="gold" icon={<ClockIcon className="h-6 w-6" />} title={g.title} note={`${g.minutes} minute read`} />
              </li>
            ))}
          </ul>
        </div>
      </div>
    </Section>
  );
}

// Full class names, so the stylesheet builder can see each one.
const EDGE: Record<Tone, string> = { teal: "border-primary", gold: "border-gold", rose: "border-vermilion", plum: "border-plum" };

/** The five countries side by side. A real table from the medium breakpoint up; on a phone each country becomes a block that names its column before each answer. */
export function PlacesGlance() {
  const COLS = ["Time zones", "Clocks change", "Fees in", "Privacy law"] as const;
  return (
    <div className="overflow-hidden rounded-2xl bg-white ring-1 ring-line shadow-[0_22px_44px_-30px_rgba(8,50,63,.5)]">
      <table className="block w-full text-left md:table">
        <caption className="sr-only">The five countries side by side: time zones, when the clocks change, the currency fees are shown in, and the privacy law that applies.</caption>
        <thead className="hidden md:table-header-group">
          <tr>
            <th scope="col" className="border-s-4 border-gold bg-primary-dark px-5 py-4 font-display text-xl font-normal text-gold">Country</th>
            {COLS.map((c) => <th key={c} scope="col" className="bg-primary-dark px-5 py-4 font-display text-xl font-normal text-gold">{c}</th>)}
          </tr>
        </thead>
        <tbody className="block md:table-row-group">
          {PLACES.map((p) => {
            const k = COUNTRY[p.slug] ?? COUNTRY.usa;
            const cells = [p.zones.map((z) => z.abbr).join(", "), p.change, p.currencyName, p.law.name];
            return (
              <tr key={p.slug} className="block border-t border-line first:border-t-0 md:table-row">
                <th scope="row" className={`block border-s-4 bg-surface px-5 py-4 font-display text-xl font-normal leading-snug text-primary-dark md:table-cell md:w-52 md:align-top ${EDGE[k.tone]}`}>
                  <Link href={`/online-quran-classes/${p.slug}`} className="underline-offset-4 hover:underline">{p.name.replace(/^the /, "The ")}</Link>
                </th>
                {cells.map((cell, i) => (
                  <td
                    key={COLS[i]}
                    data-label={COLS[i]}
                    className="block px-5 py-3 text-base leading-relaxed text-ink before:mb-0.5 before:block before:text-xs before:font-semibold before:uppercase before:tracking-[0.14em] before:text-gold-deep before:content-[attr(data-label)] md:table-cell md:py-5 md:align-top md:before:hidden"
                  >
                    {cell}
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
