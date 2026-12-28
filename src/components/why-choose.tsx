import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { href, type Locale } from "@/lib/i18n/config";
import { msg, type Tr } from "@/lib/i18n/t";
import { Arrow, rich } from "@/lib/i18n/rich";
import { Button } from "@/components/ui";
import { PROGRAMS } from "@/content/programs";

/** Line icons on a 24-unit grid. They carry no direction, so they need no mirroring for right-to-left pages. */
const ICONS = {
  clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3.5 2" /></>,
  courses: <><path d="M4 5.5A1.5 1.5 0 0 1 5.5 4H11v16H5.5A1.5 1.5 0 0 1 4 18.5z" /><path d="M13 4h5.5A1.5 1.5 0 0 1 20 5.5v13a1.5 1.5 0 0 1-1.5 1.5H13z" /></>,
  languages: <><circle cx="12" cy="12" r="9" /><path d="M3 12h18" /><path d="M12 3c2.6 2.4 4 5.6 4 9s-1.4 6.6-4 9c-2.6-2.4-4-5.6-4-9s1.4-6.6 4-9z" /></>,
  reader: <><path d="M6 3.5h8.5L19 8v12.5H6z" /><path d="M14 3.5V8.5h5" /><path d="M9 13h7M9 16.5h7" /></>,
  beginner: <><path d="M9 18h6M10 21h4" /><path d="M12 3a6 6 0 0 0-3.6 10.8c.6.5 1 1.2 1 2V16h5.2v-.2c0-.8.4-1.5 1-2A6 6 0 0 0 12 3z" /></>,
  children: <><circle cx="8.5" cy="7" r="3" /><path d="M3 20v-1.2a5.5 5.5 0 0 1 5.5-5.5H9a5.5 5.5 0 0 1 4 1.7" /><circle cx="17.5" cy="11.5" r="2.2" /><path d="M13.8 20v-.7a3.7 3.7 0 0 1 3.7-3.7 3.7 3.7 0 0 1 3.7 3.7v.7" /></>,
  steps: <><path d="M3 20h5v-5h5v-5h5V5h3" /><path d="M3 20h18" /></>,
  devices: <><rect x="2.5" y="4.5" width="13" height="10" rx="1.5" /><path d="M1.5 18.5h15" /><rect x="17.5" y="8" width="4" height="9" rx="1" /></>,
  gift: <><rect x="3.5" y="8" width="17" height="4" rx="1" /><path d="M5 12v8h14v-8M12 8v12" /><path d="M12 8c-1.2-3.2-5-3.6-5-1.6C7 8 9.6 8 12 8zM12 8c1.2-3.2 5-3.6 5-1.6C17 8 14.4 8 12 8z" /></>,
  academy: <><path d="M3 21h18" /><path d="M5 21V10.5L12 5l7 5.5V21" /><path d="M10 21v-5.5h4V21" /></>,
} satisfies Record<string, ReactNode>;

type IconName = keyof typeof ICONS;

// Only points the platform really delivers. A count (the topics) comes from the live content, not from the copy.
const WHY = {
  clock: { title: msg("Study when it suits you"), text: msg("Lessons are short and your progress is saved, so you can study in the evening or at the weekend and carry on from where you stopped.") },
  courses: { title: msg("A wide range of Islamic courses"), text: msg("{n} course topics, from Qur'an recitation and Tajweed to hadith, fiqh, tafsir and the full eight-year Aalim course.") },
  languages: { title: msg("English, Urdu and Arabic"), text: msg("The whole site reads in all three, and Urdu and Arabic pages are set right to left, so you can study in the language you think in.") },
  reader: { title: msg("Books that open in your browser"), text: msg("Read a book full screen, zoom in, jump to any page and switch to a night theme. Free titles need no account.") },
  beginner: { title: msg("Beginners are welcome"), text: msg("Study guides explain how a kitab is read, and a glossary explains the terms from matn and sharh to ijazah and taqlid.") },
  children: { title: msg("Courses for children"), text: msg("Qaida and Nazra, Hifz and Forty Hadith are marked as suited to children, so a parent can filter for them.") },
  steps: { title: msg("The Darse Nizami, board by board"), text: msg("The library follows your board's syllabus, darja by darja, with the books, notes and lessons for each darja together.") },
  devices: { title: msg("On any device"), text: msg("Lessons, the library and the book reader fit a phone, a tablet or a computer, so study does not wait for a desk.") },
  gift: { title: msg("A free way to start"), text: msg("Free courses and free books cost nothing. Premium adds more, paid by JazzCash, Easypaisa or bank transfer and checked by a person.") },
  academy: { title: msg("A home for madrasas and teachers"), text: msg("Register your academy, publish your courses and run your own students, kept separate from every other academy.") },
} satisfies Record<IconName, { title: string; text: string }>;

/** Colour of a tile: its box, the body text and the small icon chip. Five tones, so the grid is a patchwork, not ten copies of one card. */
const TONE = {
  paper: { box: "border-line bg-sheet text-ink", body: "text-muted", chip: "bg-gold/30 text-primary-dark" },
  sand: { box: "border-line bg-paper-2 text-ink", body: "text-ink/75", chip: "bg-white/70 text-primary-dark" },
  gold: { box: "border-gold-deep/25 bg-gold text-ink", body: "text-ink/80", chip: "bg-ink/10 text-ink" },
  teal: { box: "border-primary-dark bg-primary text-white", body: "text-white/90", chip: "bg-white/15 text-gold" },
  lapis: { box: "khatam border-white/10 text-white", body: "text-white/75", chip: "bg-white/10 text-gold" },
} as const;
type Tone = keyof typeof TONE;

/**
 * The big decorative words, [Urdu, Arabic]. The page reads in Urdu here (the Arabic site keeps Arabic, as the hero does). Same meaning in both.
 * "Madaris" is spelt the same way in the two languages.
 */
const WORDS = {
  why: ["کیوں علم؟", "لماذا علم؟"],
  book: ["کتاب", "كتاب"],
  free: ["مفت", "مجاني"],
  time: ["وقت", "وقتك"],
  children: ["بچے", "أطفال"],
  start: ["آغاز", "البداية"],
  madaris: ["مدارس", "مدارس"],
} as const;
type WordKey = keyof typeof WORDS;

/**
 * A word set large in the Urdu (or Arabic) display face. Decorative: the heading beside it already says the same thing in the reader's language.
 * No `dir` here: the letters already run right to left, and `dir="rtl"` on the element itself would flip its own `start`/`end` offsets.
 * The "no selecting" is written as a property, not the select-none class, because globals.css resizes any `.urdu.select-none` on Urdu pages.
 */
function Word({ w, locale, className = "" }: { w: WordKey; locale: Locale; className?: string }) {
  const ar = locale === "ar";
  return <span aria-hidden="true" lang={ar ? "ar" : "ur"} className={`${ar ? "arabic-title leading-[1.15]" : "urdu leading-[1.45]!"} pointer-events-none block [user-select:none] ${className}`}>{WORDS[w][ar ? 1 : 0]}</span>;
}

function Chip({ icon, tone }: { icon: IconName; tone: Tone }) {
  return (
    <span aria-hidden="true" className={`relative grid h-11 w-11 shrink-0 place-items-center rounded-[10px] ${TONE[tone].chip}`}>
      <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">{ICONS[icon]}</svg>
    </span>
  );
}

/** One tile: whatever picture the tile has (`top`), then its heading and one plain sentence. The tile lifts a little on hover. */
function Tile({ id, tone, t, n, top, className = "", motion = "m-deal", i = 0, grow = false }: {
  id: IconName; tone: Tone; t: Tr; n: number; top: ReactNode; className?: string; motion?: string; i?: number; grow?: boolean;
}) {
  const w = WHY[id];
  return (
    <li
      className={`${motion} group relative flex min-h-[12.5rem] flex-col justify-between gap-5 overflow-hidden rounded-[18px] border p-5 transition-[translate,box-shadow] duration-300 hover:-translate-y-1 hover:shadow-[0_32px_52px_-34px_rgba(8,50,63,.7)] sm:p-6 ${TONE[tone].box} ${className}`}
      style={{ "--i": i } as CSSProperties}
    >
      {/* Not positioned on purpose: a large decorative word inside `top` is placed against the whole tile, not against this row. */}
      <div className={grow ? "grid flex-1 place-items-center" : undefined}>{top}</div>
      <div className="relative">
        <h3 className="font-display text-xl leading-tight sm:text-2xl">{t(w.title)}</h3>
        <p className={`mt-1.5 text-[0.95rem] leading-relaxed ${TONE[tone].body}`}>{t(w.text, { n })}</p>
      </div>
    </li>
  );
}

/** Two book pages, one light and one in the night theme, with the zoom control the real reader has. Drawn in CSS, nothing to load. */
function ReaderMock() {
  const lines = ["92%", "78%", "88%", "64%", "90%", "72%", "84%"];
  return (
    <div aria-hidden="true" className="relative mx-auto h-[15rem] w-full max-w-[23rem] sm:h-[16.5rem]">
      <div className="absolute end-0 top-5 h-[13rem] w-[60%] rotate-[6deg] rounded-[8px] border border-white/10 bg-[#0d1424] p-3.5 shadow-[0_34px_50px_-22px_rgba(0,0,0,.8)] sm:h-[14.5rem]">
        <span lang="ar" dir="rtl" className="arabic-title block text-center text-lg text-gold">بسم الله الرحمن الرحيم</span>
        <span className="mt-3 block space-y-2">{lines.map((w, k) => <span key={k} className="block h-[5px] rounded-full bg-white/20" style={{ width: w }} />)}</span>
      </div>
      <div className="absolute start-0 top-0 h-[14rem] w-[64%] -rotate-[3deg] rounded-[8px] bg-[#fffdf8] p-3.5 shadow-[0_38px_56px_-24px_rgba(0,0,0,.85)] sm:h-[15.5rem]">
        <span className="mb-3 flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-vermilion/70" /><span className="h-2 w-2 rounded-full bg-gold" /><span className="h-2 w-2 rounded-full bg-primary/60" />
          <span className="ms-auto h-1.5 w-10 rounded-full bg-ink/15" />
        </span>
        <span lang="ar" dir="rtl" className="arabic-title block text-center text-lg text-primary-dark">بسم الله الرحمن الرحيم</span>
        <span className="mt-3 block space-y-2">{lines.map((w, k) => <span key={k} className="block h-[5px] rounded-full bg-ink/15" style={{ width: w }} />)}</span>
      </div>
      <span className="absolute inset-x-0 bottom-1 mx-auto flex w-fit items-center gap-4 rounded-full bg-ink px-4 py-1.5 text-sm font-semibold text-white shadow-lg ring-1 ring-white/20" dir="ltr">
        <span className="text-gold">&minus;</span><span className="tabular-nums">125%</span><span className="text-gold">+</span>
      </span>
    </div>
  );
}

/** Eight bars that climb, one for each year of the course; the last is the Aalim year. */
function Staircase() {
  return (
    <div aria-hidden="true" className="flex h-32 items-end gap-1.5 sm:gap-2.5">
      {Array.from({ length: 8 }, (_, k) => (
        <span key={k} className="flex flex-1 flex-col items-center justify-end gap-2">
          <span className={`m-stand block w-full rounded-t-[8px] ${k === 7 ? "bg-primary" : "bg-gold"}`} style={{ height: `${1.5 + k * 0.45}rem`, opacity: k === 7 ? 1 : 0.5 + k * 0.07, "--i": k } as CSSProperties} />
          <span className="text-xs font-semibold tabular-nums text-ink/60">{k + 1}</span>
        </span>
      ))}
    </div>
  );
}

/** The home page's "why choose us" section: a patchwork of ten tiles of different sizes, colours and pictures, led by large Urdu type (Arabic on the Arabic site). */
export function WhyChoose({ t, locale }: { t: Tr; locale: Locale }) {
  const n = PROGRAMS.length;
  return (
    <section className="relative overflow-x-clip">
      <div className="mx-auto max-w-6xl px-5 py-14 sm:py-16">
        <div className="grid items-end gap-x-12 gap-y-5 lg:grid-cols-[minmax(0,1fr)_auto]">
          <div>
            <p className="flex items-center gap-4 text-xs font-semibold uppercase tracking-[0.22em] text-gold-deep"><span aria-hidden="true" className="h-px w-12 bg-gold-deep" />{t("Why choose Ilm Academy")}</p>
            <h2 className="m-wipe mt-3 max-w-2xl text-4xl sm:text-5xl">{rich(t("Made for how people *actually study.*"), "text-primary")}</h2>
            <p className="mt-4 max-w-xl text-lg leading-relaxed text-muted">{t("Short lessons, three languages, a free way to start and a library that opens in your browser.")}</p>
          </div>
          <Word w="why" locale={locale} className="order-first text-[2.75rem] text-gold-deep sm:text-[3.5rem] lg:order-none lg:text-[4.5rem]" />
        </div>

        <ul className="mt-9 grid gap-3 sm:gap-4 md:grid-cols-2 lg:grid-cols-12">
          <Tile id="reader" tone="lapis" t={t} n={n} motion="m-tilt" grow className="md:col-span-2 lg:col-span-5 lg:row-span-2"
            top={
              <>
                <Word w="book" locale={locale} className="absolute start-5 top-1 text-[6rem] text-white/[.07] sm:text-[7.5rem]" />
                <ReaderMock />
              </>
            } />

          <Tile id="gift" tone="gold" t={t} n={n} motion="m-pop" i={1} className="lg:col-span-4"
            top={<div className="flex items-start justify-between gap-3"><Chip icon="gift" tone="gold" /><Word w="free" locale={locale} className="text-[3rem] text-ink sm:text-[3.5rem]" /></div>} />

          <Tile id="devices" tone="paper" t={t} n={n} motion="m-pop" i={2} className="lg:col-span-3"
            top={
              <div className="flex items-end gap-3 text-primary">
                <svg aria-hidden="true" viewBox="0 0 24 24" className="h-20 w-28" fill="none" stroke="currentColor" strokeWidth=".8" strokeLinecap="round" strokeLinejoin="round">{ICONS.devices}</svg>
                <span className="mb-1 flex gap-1" aria-hidden="true"><i className="h-2 w-2 rounded-full bg-gold" /><i className="h-2 w-2 rounded-full bg-gold/60" /><i className="h-2 w-2 rounded-full bg-gold/30" /></span>
              </div>
            } />

          <Tile id="languages" tone="teal" t={t} n={n} motion="m-focus" i={1} className="md:col-span-2 lg:col-span-7"
            top={
              <div aria-hidden="true" className="flex flex-wrap items-center gap-x-6 gap-y-2 sm:gap-x-8">
                <span className="font-display text-4xl italic sm:text-5xl">English</span>
                <span className="hidden h-9 w-px bg-white/30 sm:block" />
                <span lang="ur" dir="rtl" className="urdu text-4xl text-gold sm:text-5xl">اردو</span>
                <span className="hidden h-9 w-px bg-white/30 sm:block" />
                <span lang="ar" dir="rtl" className="arabic-title text-4xl sm:text-5xl">العربية</span>
              </div>
            } />

          <Tile id="courses" tone="paper" t={t} n={n} i={0} className="lg:col-span-4"
            top={
              <div className="flex items-end justify-between gap-3">
                <span aria-hidden="true" className="font-display text-[5rem] leading-[.8] text-primary sm:text-[6rem]">{n}</span>
                <Chip icon="courses" tone="paper" />
              </div>
            } />

          <Tile id="clock" tone="sand" t={t} n={n} i={1} className="lg:col-span-4"
            top={
              <>
                <Word w="time" locale={locale} className="absolute -top-1 end-3 text-[4rem] text-primary/20 sm:text-[5rem]" />
                <Chip icon="clock" tone="sand" />
              </>
            } />

          <Tile id="children" tone="paper" t={t} n={n} i={2} className="lg:col-span-4"
            top={<div className="flex items-start justify-between gap-3"><Chip icon="children" tone="paper" /><Word w="children" locale={locale} className="text-[3rem] text-vermilion sm:text-[3.5rem]" /></div>} />

          <Tile id="beginner" tone="paper" t={t} n={n} i={0} className="lg:col-span-4"
            top={
              <>
                <Word w="start" locale={locale} className="absolute -top-1 end-4 text-[3.75rem] text-gold/60 sm:text-[4.5rem]" />
                <Chip icon="beginner" tone="paper" />
              </>
            } />

          <Tile id="steps" tone="sand" t={t} n={n} motion="m-focus" i={1} className="md:col-span-2 lg:col-span-8" top={<Staircase />} />

          <Tile id="academy" tone="lapis" t={t} n={n} motion="m-lift" className="min-h-[11rem] md:col-span-2 lg:col-span-12"
            top={
              <>
                <svg aria-hidden="true" viewBox="0 0 120 160" className="pointer-events-none absolute -bottom-24 -end-4 h-80 w-60 text-gold/25" fill="none" stroke="currentColor" strokeWidth="1.2">
                  <path d="M8 160V70a52 52 0 0 1 104 0v90" /><path d="M24 160V72a36 36 0 0 1 72 0v88" /><path d="M40 160V74a20 20 0 0 1 40 0v86" />
                </svg>
                <div className="flex items-center gap-5">
                  <Chip icon="academy" tone="lapis" />
                  <Word w="madaris" locale={locale} className="gold-shimmer text-[3rem] sm:text-[3.75rem]" />
                </div>
              </>
            } />
        </ul>

        <div className="mt-9 flex flex-wrap items-center gap-5">
          <Button href={href(locale, "/programs")} variant="primary" size="lg">{t("All course topics")}</Button>
          <Link href={href(locale, "/library")} className="text-sm font-semibold text-primary hover:underline">{t("Open the library")} <Arrow /></Link>
        </div>
      </div>
    </section>
  );
}
