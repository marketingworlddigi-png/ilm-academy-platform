/* The photographs are served as-is, so a plain <img> is the intended way to lay them behind a band. */
/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import type { CSSProperties } from "react";
import { JsonLd } from "@/components/json-ld";
import { ProgramShelf } from "@/components/program-shelf";
import { Button } from "@/components/ui";
import { AUDIENCES } from "@/content/academy/audiences";
import { TRIAL_HREF } from "@/content/academy/brand";
import type { Course } from "@/content/academy/courses";
import { siteCourses } from "@/lib/site-courses-live";
import { HOME_FAQ } from "@/content/academy/faq";
import { HERO_LINES } from "@/content/academy/hero-copy";
import { LESSON_MINUTES, SIBLING_DISCOUNT, money, price } from "@/content/academy/fees";
import { PLACES } from "@/content/academy/places";
import { HOW, TEACHERS } from "@/content/academy/policies";
import { SHELF_TABS, tabsFor } from "@/content/academy/posters";
import { PHOTOS } from "@/content/banners";
import { academyCourseListLd, academyPageLd } from "@/lib/academy-schema";
import { EnrollLink, FaqList, Section, SectionHead, Wrap } from "../bits";
import { COUNTRY, ExampleWeek } from "../blocks";
import { CoursePosterCard } from "../course-poster";
import { FeeTable } from "../fee-table";
import { TrialForm } from "../forms";
import { HeroCopy } from "../hero-copy";
import { HeroPhotos } from "../hero-photos";
import { HomeTermPlans } from "../home-term-plans";
import { ArrowIcon, CheckIcon, PeopleIcon, RepeatIcon, ShieldIcon, SmileIcon, SproutIcon, SwapIcon, UserIcon } from "../icons";
import { LessonWindow } from "../lesson-window";

export const HOME_META = {
  title: "Online Quran Classes for Kids and Adults: Live Teachers, Free Trial",
  description: "Live one-to-one and small-group Quran lessons for families in the USA, UK, Canada, Australia and Europe. Male or female teachers, your time zone, and a free trial class.",
};

// The academy's home page. One job: get a parent or an adult learner to book the free trial, and answer the questions they have first.
// Everything here is read from the content files, so the fees, the course names and the answers match the pages they link to.

function Hero() {
  const from = money(price("group", "core", 2, "USD"), "USD");
  return (
    <section className="khatam text-white">
      <Wrap className="grid gap-8 pb-12 pt-8 sm:pb-14 sm:pt-12 lg:grid-cols-[1.2fr_0.8fr] lg:items-center lg:gap-14">
        <div>
          <p className="rise flex items-center gap-4 text-xs font-semibold uppercase tracking-[0.28em] text-gold">
            <span aria-hidden="true" className="grow-x h-px w-12 bg-gold" />Live online Quran and Islamic studies
          </p>
          <HeroCopy lines={HERO_LINES} />
          <div className="rise mt-6 flex flex-col gap-3 sm:flex-row sm:items-center" style={{ "--i": 3 } as CSSProperties}>
            <Button href={TRIAL_HREF} variant="gold" size="lg">Book a free trial class</Button>
            <EnrollLink />
          </div>
          <p className="rise mt-4 text-sm text-white/65" style={{ "--i": 4 } as CSSProperties}>
            One free 30-minute lesson, no card needed. <Link href="/fees" className="font-semibold text-gold underline underline-offset-4">Plans from {from} a month</Link>.
          </p>
        </div>
        <div className="acad-hero rise mx-auto w-full lg:ms-auto lg:me-0" style={{ "--i": 3 } as CSSProperties}>
          <HeroPhotos />
        </div>
      </Wrap>
    </section>
  );
}

/** One colour and one icon for each kind of learner, so the four doors are told apart at a glance. */
const DOOR: Record<string, { bar: string; chip: string; Icon: typeof SmileIcon }> = {
  kids: { bar: "from-primary to-[#2bb3bf]", chip: "bg-gradient-to-br from-primary to-[#2bb3bf] text-white", Icon: SmileIcon },
  adults: { bar: "from-gold to-[#e8951a]", chip: "bg-gradient-to-br from-gold to-[#e8951a] text-ink", Icon: UserIcon },
  sisters: { bar: "from-vermilion to-[#e8607a]", chip: "bg-gradient-to-br from-vermilion to-[#e8607a] text-white", Icon: ShieldIcon },
  "new-muslims": { bar: "from-plum to-[#a04aa8]", chip: "bg-gradient-to-br from-plum to-[#a04aa8] text-white", Icon: SproutIcon },
};

/** Four doors in, one for each kind of learner. They sit over the lower edge of the hero, so the first screen leads straight into them. */
function Who() {
  return (
    <section aria-labelledby="who-title" className="relative z-10 -mt-8 sm:-mt-10">
      <Wrap className="pb-12 sm:pb-16">
        <h2 id="who-title" className="sr-only">Who our classes are for</h2>
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 lg:gap-5">
          {AUDIENCES.map((a) => {
            const d = DOOR[a.id] ?? DOOR.kids;
            return (
              <li key={a.id}>
                <Link href={`/for/${a.slug}`} className="group relative flex h-full flex-col overflow-hidden rounded-2xl bg-white p-5 pt-6 shadow-[0_22px_44px_-26px_rgba(8,50,63,.6)] ring-1 ring-line transition duration-300 hover:-translate-y-1 hover:shadow-[0_34px_54px_-28px_rgba(8,50,63,.65)] sm:p-6 sm:pt-7">
                  <span aria-hidden="true" className={`absolute inset-x-0 top-0 h-1.5 bg-gradient-to-r ${d.bar}`} />
                  <span className={`grid h-12 w-12 place-items-center rounded-xl shadow-md ${d.chip}`}><d.Icon className="h-6 w-6" /></span>
                  <span className="mt-4 text-xs font-semibold uppercase tracking-[0.2em] text-gold-deep">{a.name}</span>
                  <span className="mt-1.5 font-display text-xl leading-snug text-primary-dark">{a.heading}</span>
                  <span className="mt-auto flex items-center gap-2 pt-4 text-sm font-semibold text-primary group-hover:text-primary-dark">
                    {a.title}
                    <ArrowIcon className="h-4 w-4 shrink-0 transition-transform duration-200 group-hover:translate-x-1" />
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </Wrap>
    </section>
  );
}

/** The courses as a dark gallery of posters, a page of three at a time that turns by itself every six seconds, with filters. Every course is also a plain link in the footer and on /courses. */
function Courses({ courses }: { courses: Course[] }) {
  return (
    <section id="courses" aria-labelledby="courses-title" className="khatam acad-courses overflow-x-clip text-white">
      <Wrap className="pt-12 sm:pt-14">
        <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
          <div className="max-w-3xl">
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-gold">What you can learn</p>
            <h2 id="courses-title" className="mt-2 text-3xl leading-tight text-white sm:text-4xl">Courses from the first letter to the meaning of the verses</h2>
            <p className="mt-3 text-base leading-relaxed text-white/75">
              Most students begin with one course and add another after a few months. The tags show who each course is for, and every lesson is 30 minutes: the trial lesson decides where each student starts.
            </p>
          </div>
          <Link href="/courses" className="text-sm font-semibold text-gold hover:underline">See every course <span aria-hidden="true">&rarr;</span></Link>
        </div>
      </Wrap>
      <Wrap className="pb-10 pt-6 sm:pb-12">
        <ProgramShelf
          tabs={SHELF_TABS} autoAdvance={3500}
          items={courses.map((c, i) => ({ id: c.slug, tabs: tabsFor(c), node: <CoursePosterCard c={c} eager={i < 3} /> }))}
          labels={{
            filter: "Filter courses", region: "Courses, use the arrows to see more", prev: "Previous", next: "Next",
            showing: "Showing {n} courses", range: "{from} to {to} of {total}", single: "{n} of {total}",
          }} />
      </Wrap>
    </section>
  );
}

/** From the form to the first lesson, as a line of numbered steps. */
function Path() {
  const steps = HOW.steps.slice(0, 4);
  return (
    <Section id="how" className="acad-warm">
      <SectionHead align="center" eyebrow="How it works" title="From the booking form to the first lesson in a few days" />
      {/* One column with a rail on the left up to the large breakpoint, then four centred columns joined by a line that runs from the middle of one number to the middle of the next. */}
      <ol className="mx-auto mt-12 grid max-w-2xl gap-10 lg:max-w-none lg:grid-cols-4 lg:gap-6">
        {steps.map((s, i) => (
          <li key={s.h} className="relative ps-16 lg:ps-0 lg:pt-[4.25rem] lg:text-center">
            <span aria-hidden="true" className="absolute start-0 top-0 z-10 grid h-12 w-12 place-items-center rounded-full bg-primary-dark font-display text-xl text-gold shadow-[0_0_0_5px_rgba(245,166,35,.25),0_10px_20px_-8px_rgba(8,50,63,.6)] lg:start-1/2 lg:-ms-6">{i + 1}</span>
            {i < steps.length - 1 && (
              <span aria-hidden="true" className="absolute start-6 top-14 -bottom-8 w-0.5 bg-gradient-to-b from-gold to-gold/10 lg:start-1/2 lg:top-6 lg:bottom-auto lg:h-0.5 lg:w-[calc(100%+1.5rem)] lg:bg-gradient-to-r" />
            )}
            <h3 className="font-display text-xl text-primary-dark lg:text-[1.4rem]">{s.h}</h3>
            <p className="mt-2 leading-relaxed text-ink">{s.p}</p>
          </li>
        ))}
      </ol>
      <div className="mt-12 flex flex-wrap items-center justify-center gap-x-6 gap-y-4">
        <Button href={TRIAL_HREF} variant="gold" size="lg">Book a free trial class</Button>
        <EnrollLink tone="light" />
        <Link href="/how-it-works" className="inline-flex items-center gap-2 font-semibold text-primary underline underline-offset-4 hover:text-primary-dark">
          The full steps, and what you need for a lesson <ArrowIcon className="h-4 w-4" />
        </Link>
      </div>
    </Section>
  );
}

/** What a lesson looks like, drawn, with the example week beside it. */
function Lesson() {
  return (
    <Section tone="sheet" id="lesson">
      <div className="grid items-start gap-12 lg:grid-cols-[1.05fr_0.95fr] lg:gap-16">
        <div className="lg:sticky lg:top-28">
          <LessonWindow />
        </div>
        <div>
          <SectionHead
            eyebrow="Inside a lesson"
            title="The page is on the screen, and the student reads it aloud"
            lead="The teacher shares the page and listens to every line. A wrong sound is stopped and said again until it is right. Afterwards you get a few lines on what was covered and what to practice."
          />
          <ExampleWeek />
        </div>
      </div>
    </Section>
  );
}

/** One saying, set large over a photograph of an old Quran, between the dense sections. */
function Saying() {
  const ph = PHOTOS.quran1697;
  return (
    <section aria-label="A saying of the Prophet" className="khatam relative isolate overflow-hidden text-center text-white">
      <img src={`/images/banners/${ph.slug}-1920.webp`} srcSet={`/images/banners/${ph.slug}-960.webp 960w, /images/banners/${ph.slug}-1920.webp ${ph.w}w`} sizes="100vw"
        width={ph.w} height={ph.h} alt="" loading="lazy" decoding="async" className="absolute inset-0 -z-10 h-full w-full object-cover opacity-35" style={{ objectPosition: ph.pos }} />
      <span aria-hidden="true" className="absolute inset-0 -z-10 bg-[linear-gradient(to_bottom,rgba(4,26,34,0.55),rgba(4,26,34,0.82))]" />
      <figure className="relative mx-auto max-w-4xl px-5 py-20 sm:py-28">
        <p lang="ar" dir="rtl" className="arabic-title gold-shimmer text-[clamp(2.4rem,6.5vw,4.8rem)] leading-snug">طلب العلم فريضة على كل مسلم</p>
        <blockquote className="mx-auto mt-6 max-w-2xl font-display text-2xl text-white/90 sm:text-3xl">Seeking knowledge is an obligation upon every Muslim.</blockquote>
        <figcaption className="mt-5 flex items-center justify-center gap-4 text-xs font-semibold uppercase tracking-[0.3em] text-gold">
          <span aria-hidden="true" className="h-px w-10 bg-gold/70" />Reported by Ibn Majah<span aria-hidden="true" className="h-px w-10 bg-gold/70" />
        </figcaption>
      </figure>
    </section>
  );
}

function Fees() {
  return (
    <Section id="fees" className="acad-cool">
      <div className="grid gap-10 lg:grid-cols-[0.8fr_1.2fr] lg:items-start lg:gap-14">
        <div>
          <SectionHead eyebrow="Fees" title="Prices you can read before you book" lead="Every plan is 30 minutes a lesson, billed monthly. You are quoted in writing before you pay anything." />
          {/* Always one row. In a column wide enough (400px+) they are compact pills; in a narrower one they become three equal tiles. */}
          <div className="@container mt-7">
            <ul className="grid grid-cols-3 gap-2 @[25rem]:flex @[25rem]:flex-nowrap">
              {["No contract", "No setup fee", "Free trial lesson"].map((t) => (
                <li key={t} className="flex flex-col items-center gap-1.5 rounded-2xl bg-white px-1.5 py-3 text-center text-[12.5px] font-semibold leading-tight text-primary-dark shadow-sm ring-1 ring-line @[25rem]:flex-row @[25rem]:gap-1.5 @[25rem]:whitespace-nowrap @[25rem]:rounded-full @[25rem]:py-1.5 @[25rem]:pe-3 @[25rem]:ps-2 @[25rem]:text-[13px]">
                  <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-primary text-white @[25rem]:h-5 @[25rem]:w-5"><CheckIcon className="h-3.5 w-3.5 @[25rem]:h-3 @[25rem]:w-3" /></span>
                  {t}
                </li>
              ))}
            </ul>
          </div>
          <div className="mt-7 flex items-center gap-4 rounded-2xl bg-gradient-to-br from-gold to-[#e8951a] p-4 text-ink shadow-[0_18px_34px_-20px_rgba(154,90,0,.8)] sm:p-5">
            <span className="font-display text-5xl leading-none sm:text-6xl">{SIBLING_DISCOUNT}%</span>
            <p className="font-semibold leading-snug">off each additional child, when brothers and sisters learn together.</p>
          </div>
          <div className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-4">
            <EnrollLink tone="light" />
            <Link href="/fees" className="inline-flex items-center gap-2 font-semibold text-primary underline underline-offset-4 hover:text-primary-dark">
              Every plan, with Hifz and Arabic prices <ArrowIcon className="h-4 w-4" />
            </Link>
          </div>
        </div>
        <FeeTable core />
      </div>
    </Section>
  );
}

/** An icon and a colour for each thing a family can choose about the teacher, in the order the content lists them. */
const CHOICE = [
  { Icon: PeopleIcon, chip: "bg-gradient-to-br from-primary to-[#2bb3bf] text-white" },
  { Icon: RepeatIcon, chip: "bg-gradient-to-br from-gold to-[#e8951a] text-ink" },
  { Icon: SwapIcon, chip: "bg-gradient-to-br from-vermilion to-[#e8607a] text-white" },
];

function Teachers() {
  return (
    <Section id="teachers" className="acad-warm">
      <div className="grid gap-10 lg:grid-cols-[1fr_1.05fr] lg:gap-14">
        <div>
          <SectionHead eyebrow="Teachers" title="Male or female, and the same one each week" lead="Every teacher is chosen one by one, and you are told their name before the first lesson." />
          <ul className="mt-8 space-y-3.5">
            {TEACHERS.choose.map((c, i) => {
              const k = CHOICE[i] ?? CHOICE[0];
              return (
                <li key={c.h} className="flex gap-4 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-line transition-shadow duration-200 hover:shadow-md sm:p-5">
                  <span className={`grid h-12 w-12 shrink-0 place-items-center rounded-xl shadow-md ${k.chip}`}><k.Icon className="h-6 w-6" /></span>
                  <div>
                    <h3 className="font-display text-xl text-primary-dark">{c.h}</h3>
                    <p className="mt-1 leading-relaxed text-ink">{c.p}</p>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>

        <div className="khatam relative overflow-hidden rounded-3xl p-6 text-white shadow-[0_34px_60px_-34px_rgba(8,50,63,.8)] sm:p-9">
          <div className="flex items-center gap-4 sm:gap-5">
            <span className="gold-shimmer font-display text-7xl leading-none sm:text-8xl">{TEACHERS.vetting.length}</span>
            <h3 className="font-display text-2xl leading-tight text-white sm:text-[1.7rem]">checks on every teacher, from the first recitation to the first month</h3>
          </div>
          <ol className="mt-7 space-y-5">
            {TEACHERS.vetting.map((v, i) => (
              <li key={v} className="relative flex gap-4">
                {i < TEACHERS.vetting.length - 1 && <span aria-hidden="true" className="absolute start-[0.9rem] top-9 -bottom-5 w-px bg-gradient-to-b from-gold/70 to-gold/10" />}
                <span aria-hidden="true" className="grid h-[1.85rem] w-[1.85rem] shrink-0 place-items-center rounded-full border border-gold/70 bg-gold/15 text-sm font-semibold text-gold">{i + 1}</span>
                <span className="leading-relaxed text-white/85">{v}</span>
              </li>
            ))}
          </ol>
          <Link href="/teachers" className="mt-8 inline-flex items-center gap-2 font-semibold text-gold underline underline-offset-4 hover:text-white">
            How we choose teachers <ArrowIcon className="h-4 w-4" />
          </Link>
        </div>
      </div>
    </Section>
  );
}

function Places() {
  return (
    <Section id="where">
      <SectionHead align="center" eyebrow="Where we teach" title="Lessons in your own time zone" lead="The booking form shows lesson times in your time zone, and fees in your own currency." />
      {/* Five countries on a six-column grid: the first three take two columns each and the last two take three, so both rows fill the width. The 1px gap shows the line colour between them. */}
      <ul className="mt-10 grid gap-px overflow-hidden rounded-3xl bg-line shadow-[0_30px_60px_-36px_rgba(8,50,63,.55)] ring-1 ring-line md:grid-cols-6">
        {PLACES.map((p, i) => {
          const c = COUNTRY[p.slug] ?? { code: p.short.slice(0, 2).toUpperCase(), ink: "from-primary to-[#2bb3bf]" };
          return (
            <li key={p.slug} className={`bg-white ${i < 3 ? "md:col-span-2" : "md:col-span-3"}`}>
              <Link href={`/online-quran-classes/${p.slug}`} className="group flex h-full flex-col p-5 transition-colors duration-200 hover:bg-gold/10 sm:p-6">
                {/* The country code sits beside the title in a fixed-width column, so every title starts on the same line and the card stays short. */}
                <span className="flex items-center gap-4">
                  <span aria-hidden="true" className={`w-[4.5rem] shrink-0 bg-gradient-to-br bg-clip-text font-display text-5xl leading-none text-transparent ${c.ink}`}>{c.code}</span>
                  <span className="font-display text-xl leading-snug text-primary-dark">Online Quran classes in {p.short}</span>
                </span>
                <span className="mt-3 text-[0.95rem] text-ink">Fees in {p.currencyName}.</span>
                <span className="mt-3 flex flex-wrap gap-1.5">
                  {p.zones.map((z) => (
                    <span key={z.abbr} className="rounded-full bg-surface px-2.5 py-0.5 text-xs font-semibold tracking-wide text-primary-dark ring-1 ring-line">{z.abbr}</span>
                  ))}
                </span>
                <span className="mt-auto flex items-center gap-2 pt-4 text-sm font-semibold text-primary group-hover:text-primary-dark">
                  Times, school terms and fees <ArrowIcon className="h-4 w-4 shrink-0 transition-transform duration-200 group-hover:translate-x-1" />
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </Section>
  );
}

function Questions() {
  return (
    <Section id="faq" className="acad-cool">
      <div className="grid gap-10 lg:grid-cols-[0.8fr_1.2fr] lg:gap-14">
        <div className="lg:sticky lg:top-28 lg:self-start">
          <SectionHead eyebrow="Questions" title="What parents and new students ask first" />
          <div className="khatam relative mt-8 overflow-hidden rounded-3xl p-6 text-white shadow-[0_30px_54px_-32px_rgba(8,50,63,.85)] sm:p-7">
            <p className="font-display text-2xl leading-snug text-white sm:text-[1.7rem]">Still unsure? Try one lesson and see.</p>
            <p className="mt-2 leading-relaxed text-white/75">One free 30-minute lesson, no card needed.</p>
            <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-3">
              <Button href={TRIAL_HREF} variant="gold">Book a free trial class</Button>
              <Link href="/faq" className="inline-flex items-center gap-2 font-semibold text-gold underline underline-offset-4 hover:text-white">
                All questions <ArrowIcon className="h-4 w-4" />
              </Link>
            </div>
          </div>
        </div>
        <FaqList items={HOME_FAQ} variant="cards" />
      </div>
    </Section>
  );
}

function Book({ courses }: { courses: Course[] }) {
  const ph = PHOTOS.badshahiArch;
  return (
    <section id="book" className="khatam relative isolate overflow-clip text-white" aria-labelledby="book-title">
      <img src={`/images/banners/${ph.slug}-1920.webp`} srcSet={`/images/banners/${ph.slug}-960.webp 960w, /images/banners/${ph.slug}-1920.webp ${ph.w}w`} sizes="100vw"
        width={ph.w} height={ph.h} alt="" loading="lazy" decoding="async" className="absolute inset-0 -z-10 h-full w-full object-cover opacity-25" style={{ objectPosition: ph.pos }} />
      <span aria-hidden="true" className="absolute inset-0 -z-10 bg-[linear-gradient(to_right,rgba(4,26,34,0.9),rgba(4,26,34,0.55))]" />
      <Wrap className="grid gap-10 py-16 sm:py-20 lg:grid-cols-[0.8fr_1.2fr] lg:gap-16">
        <div className="lg:sticky lg:top-24 lg:self-start">
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-gold">Free trial class</p>
          <h2 id="book-title" className="mt-2 text-4xl leading-tight text-white sm:text-5xl">Book your free trial</h2>
          <p className="mt-4 max-w-md text-lg leading-relaxed text-white/75">
            Tell us who is learning and when you are free. We reply with a lesson time in your time zone and the name of the teacher.
          </p>
          <ul className="mt-6 space-y-2.5 text-white/90">
            {[`One ${LESSON_MINUTES}-minute lesson, one-to-one`, "No card, and nothing renews afterwards", "A written plan after the lesson"].map((t) => (
              <li key={t} className="flex items-start gap-3">
                <span aria-hidden="true" className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full bg-gold text-ink"><CheckIcon className="h-3.5 w-3.5" /></span>
                {t}
              </li>
            ))}
          </ul>
          <div className="mt-8 hidden rounded-2xl border border-white/15 bg-white/[0.06] p-6 lg:block">
            <h3 className="text-xs font-semibold uppercase tracking-[0.2em] text-gold">After you send the form</h3>
            <ol className="mt-4 space-y-4">
              {[
                ["Within one working day", "We write back with a lesson time in your time zone and the name of the teacher. If the time does not suit you, we offer another."],
                ["On the day", `The lesson is ${LESSON_MINUTES} minutes on video. The teacher listens to the student and explains how lessons work.`],
                ["Afterwards", "You get a short written plan with the course, the lessons a week and the price. You decide, and we do not ask for card details."],
              ].map(([h, p], i) => (
                <li key={h} className="flex gap-4">
                  <span aria-hidden="true" className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-gold/60 font-display text-base text-gold">{i + 1}</span>
                  <p className="leading-relaxed text-white/80"><strong className="block font-semibold text-white">{h}</strong>{p}</p>
                </li>
              ))}
            </ol>
          </div>
          <div className="mt-5 hidden rounded-2xl border border-white/15 bg-white/[0.06] p-6 lg:block">
            <h3 className="text-xs font-semibold uppercase tracking-[0.2em] text-gold">What you need for the lesson</h3>
            <ul className="mt-3 space-y-2 text-white/80">
              {HOW.needs.map((n) => (
                <li key={n} className="flex items-start gap-3">
                  <span aria-hidden="true" className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-gold" />
                  {n}
                </li>
              ))}
            </ul>
          </div>
        </div>
        <div className="rounded-2xl bg-paper p-5 text-ink shadow-xl sm:p-8">
          <TrialForm courses={courses} />
        </div>
      </Wrap>
    </section>
  );
}

export async function AcademyHome() {
  const courses = await siteCourses();
  return (
    <>
      <Hero />
      <Who />
      <Courses courses={courses} />
      <Path />
      <Lesson />
      <Saying />
      <Fees />
      <HomeTermPlans />
      <Teachers />
      <Places />
      <Questions />
      <Book courses={courses} />
      <JsonLd data={academyPageLd({
        path: "/", type: "WebPage", name: "Online Quran classes for kids and adults",
        description: "Live one-to-one and small-group Quran and Islamic studies lessons for families in the USA, UK, Canada, Australia and Europe, with male and female teachers and a free trial class.",
      })} />
      <JsonLd data={academyCourseListLd(courses)} />
    </>
  );
}
