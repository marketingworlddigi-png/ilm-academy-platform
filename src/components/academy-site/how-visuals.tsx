import Link from "next/link";
import type { CSSProperties } from "react";
import { Button } from "@/components/ui";
import { TRIAL_HREF } from "@/content/academy/brand";
import { HOW } from "@/content/academy/policies";
import { IconChip, WEEK } from "./blocks";
import { Section, SectionHead } from "./bits";
import { ArrowIcon, BookIcon, CalendarIcon, CheckIcon, ClockIcon, CoinIcon, GlobeIcon, MailIcon, PeopleIcon, RepeatIcon, TargetIcon, VideoIcon } from "./icons";

// The pictures on the How it works page: the six steps as one path down the page, the four things a lesson needs, and an example week as a
// strip of days. Every word comes from HOW and WEEK, so this page cannot say something the content files do not. The motion is the site's own
// scroll-linked classes (still pictures for anyone who prefers reduced motion), and nothing here depends on it to be readable.

const at = (i: number) => ({ "--i": i }) as CSSProperties;

const STEP_ICONS = [CalendarIcon, ClockIcon, VideoIcon, TargetIcon, RepeatIcon, MailIcon];
const NEED_ICONS = [VideoIcon, GlobeIcon, PeopleIcon, BookIcon];

/** The facts a visitor wants before reading anything else, as a row of small tags for the top of the page. */
export function HowGlance() {
  return (
    <ul className="flex flex-wrap gap-2.5">
      {HOW.glance.map((g) => (
        <li key={g} className="inline-flex items-center gap-2 rounded-full bg-white/10 py-2 pe-4 ps-3 text-[0.95rem] font-medium text-white ring-1 ring-white/25">
          <CheckIcon className="h-4 w-4 text-gold" />
          {g}
        </li>
      ))}
    </ul>
  );
}

/** The six steps as one path. Two columns on a wide screen, with the steps taking turns either side of a line that draws as you scroll; one column on a phone. */
export function HowJourney() {
  return (
    <ol className="relative mx-auto max-w-5xl">
      <span aria-hidden="true" className="absolute bottom-4 start-6 top-4 w-1 -translate-x-1/2 rounded-full bg-line lg:start-1/2" />
      <span aria-hidden="true" className="m-draw-y absolute bottom-4 start-6 top-4 w-1 -translate-x-1/2 rounded-full bg-gradient-to-b from-gold via-gold to-primary lg:start-1/2" />
      {HOW.steps.map((s, i) => {
        const Icon = STEP_ICONS[i] ?? CheckIcon;
        const right = i % 2 === 1;
        const n = String(i + 1).padStart(2, "0");
        return (
          <li key={s.h} className="relative grid grid-cols-[3rem_1fr] items-start gap-x-5 pb-8 last:pb-0 lg:grid-cols-[1fr_4.5rem_1fr] lg:gap-x-0 lg:pb-14">
            <span
              aria-hidden="true"
              className="m-node relative z-10 grid h-12 w-12 place-items-center rounded-full bg-primary-dark font-display text-xl text-gold shadow-[0_0_0_5px_rgba(245,166,35,.28),0_12px_22px_-8px_rgba(8,50,63,.65)] lg:col-start-2 lg:row-start-1 lg:mt-5 lg:h-14 lg:w-14 lg:justify-self-center lg:text-2xl"
            >
              {i + 1}
            </span>
            <div
              className={`${right ? "m-from-end lg:col-start-3 lg:ps-10" : "m-row lg:col-start-1 lg:pe-10"} relative min-w-0 lg:row-start-1`}
              style={at(0)}
            >
              <div className="rounded-3xl bg-white p-5 ring-1 ring-line shadow-[0_26px_46px_-32px_rgba(8,50,63,.55)] transition-shadow duration-200 hover:shadow-[0_30px_50px_-28px_rgba(8,50,63,.6)] sm:p-7">
                <div className="flex flex-wrap items-center gap-3">
                  <IconChip tone={right ? "gold" : "teal"} size="sm"><Icon className="h-5 w-5" /></IconChip>
                  <span className="rounded-full bg-gold/20 px-3 py-1 text-xs font-semibold uppercase tracking-[0.14em] text-gold-deep">{s.when}</span>
                </div>
                <h3 className="mt-4 font-display text-2xl leading-snug text-primary-dark sm:text-[1.75rem]">{s.h}</h3>
                <p className="mt-2 text-[1.05rem] leading-relaxed text-ink">{s.p}</p>
                {i === 0 && (
                  <p className="mt-5">
                    <Button href={TRIAL_HREF} variant="gold">Book the free trial <ArrowIcon className="h-4 w-4" /></Button>
                  </p>
                )}
              </div>
            </div>
            <span
              aria-hidden="true"
              className={`m-unveil hidden select-none self-center font-display text-[8.5rem] leading-none text-transparent lg:row-start-1 lg:block ${right ? "lg:col-start-1 lg:justify-self-end lg:pe-12" : "lg:col-start-3 lg:ps-12"}`}
              style={{ WebkitTextStroke: "2px rgba(232,149,26,.55)", ...at(1) }}
            >
              {n}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

/** What a lesson needs, as a dark band: four things in a row with a ringed icon each, no cards. */
export function HowNeeds() {
  return (
    <Section tone="dark" className="overflow-hidden">
      <SectionHead light align="center" eyebrow="Before the first lesson" title="What you need for a lesson" lead="Four things make a lesson go smoothly." />
      <ul className="mx-auto mt-12 grid max-w-5xl gap-8 sm:grid-cols-2 lg:grid-cols-4 lg:gap-6">
        {HOW.needs.map((n, i) => {
          const Icon = NEED_ICONS[i] ?? CheckIcon;
          return (
            <li key={n} className="m-pop flex items-start gap-4 lg:flex-col lg:items-center lg:text-center" style={at(i)}>
              <span aria-hidden="true" className="grid h-16 w-16 shrink-0 place-items-center rounded-full bg-white/10 text-gold ring-2 ring-gold/60 shadow-[0_14px_26px_-14px_rgba(0,0,0,.6)]">
                <Icon className="h-7 w-7" />
              </span>
              <p className="text-lg leading-snug text-white">{n}</p>
            </li>
          );
        })}
      </ul>
    </Section>
  );
}

const PLURAL = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** The example week as a strip of days: lessons are the filled days, practice the tinted ones, rest the quiet one. */
export function HowWeek() {
  const lessons = WEEK.filter((d) => d.lesson).length;
  const rest = WEEK.filter((d) => d.what === "Rest").length;
  const practice = WEEK.length - lessons - rest;
  return (
    <figure>
      <ol className="grid gap-3 sm:grid-cols-2 lg:grid-cols-7 lg:gap-3">
        {WEEK.map((d, i) => {
          const kind = d.lesson ? "lesson" : d.what === "Rest" ? "rest" : "practice";
          const box =
            kind === "lesson"
              ? "bg-primary-dark text-white shadow-[0_22px_38px_-24px_rgba(8,50,63,.8)]"
              : kind === "practice"
                ? "bg-gold/[0.16] text-ink ring-1 ring-gold/50"
                : "bg-surface text-muted ring-1 ring-line";
          return (
            <li key={d.day} className={`m-deal flex gap-4 rounded-2xl p-4 lg:flex-col lg:gap-3 lg:p-5 ${box}`} style={at(i)}>
              <div className="flex w-24 shrink-0 items-center gap-3 lg:w-auto lg:justify-between">
                <span className={`font-display text-2xl leading-none ${kind === "lesson" ? "text-gold" : kind === "rest" ? "text-muted" : "text-primary-dark"}`}>{d.day}</span>
                {kind === "lesson" && <VideoIcon className="h-5 w-5 text-gold" />}
                {kind === "practice" && <BookIcon className="h-5 w-5 text-gold-deep" />}
              </div>
              <div className="min-w-0">
                <p className="font-semibold">{d.what}</p>
                <p className={`mt-0.5 text-sm leading-snug ${kind === "lesson" ? "text-white/80" : "text-muted"}`}>{d.note}</p>
              </div>
            </li>
          );
        })}
      </ol>
      <figcaption className="mt-6 text-base leading-relaxed text-muted">
        <span className="block font-semibold text-primary-dark">{PLURAL(lessons, "lesson", "lessons")}, {PLURAL(practice, "day", "days")} of practice and {PLURAL(rest, "day", "days")} of rest.</span>
        <span className="block">Only an example: four lessons a week for a nine-year-old learning to read. Your real days and times are set with you.</span>
      </figcaption>
    </figure>
  );
}

/** The gold band under the week: how many lessons most families start with, and where the prices are. */
export function HowPlanBand() {
  return (
    <div className="relative mt-12 overflow-hidden rounded-3xl bg-gradient-to-br from-gold to-[#e8951a] p-6 text-ink shadow-[0_30px_54px_-30px_rgba(154,90,0,.8)] sm:p-9 lg:flex lg:items-center lg:justify-between lg:gap-10">
      <div className="flex items-start gap-5">
        <IconChip tone="teal" size="lg"><CoinIcon className="h-7 w-7" /></IconChip>
        <div>
          <h2 className="text-3xl leading-tight text-ink sm:text-4xl">Choosing a plan</h2>
          <p className="mt-2 max-w-xl text-lg leading-relaxed">Most families start with three or four lessons a week and adjust after the first month. The fees page lists every plan.</p>
        </div>
      </div>
      <div className="mt-6 flex flex-wrap gap-3 lg:mt-0 lg:shrink-0">
        <Link href="/fees" className="inline-flex items-center gap-2 rounded-[10px] bg-primary-dark px-6 py-3 text-base font-semibold text-white shadow-md transition-colors hover:bg-ink">
          See the fees <ArrowIcon className="h-4 w-4" />
        </Link>
        <Link href="/fees#term-plans" className="inline-flex items-center gap-2 rounded-[10px] border-2 border-ink/35 px-6 py-3 text-base font-semibold text-ink transition-colors hover:bg-white/30">
          Six-month and yearly plans
        </Link>
      </div>
    </div>
  );
}

/** The note under the comparison table: a short title and the sentence that explains it, set large enough to be read as part of the page. */
export function CompareNote({ title, children }: { title: string; children: string }) {
  return (
    <div className="mt-8 flex flex-col gap-4 rounded-3xl bg-primary-dark p-6 text-white shadow-[0_30px_54px_-34px_rgba(8,50,63,.85)] sm:flex-row sm:items-center sm:gap-6 sm:p-8">
      <IconChip tone="gold" size="lg"><RepeatIcon className="h-7 w-7" /></IconChip>
      <div>
        <h3 className="font-display text-2xl leading-snug text-white sm:text-3xl">{title}</h3>
        <p className="mt-1.5 text-lg leading-relaxed text-white/85">{children}</p>
      </div>
    </div>
  );
}
