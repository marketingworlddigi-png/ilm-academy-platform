import Link from "next/link";
import type { ComponentType } from "react";
import { JsonLd } from "@/components/json-ld";
import { Button } from "@/components/ui";
import { ENROLL_HREF, TRIAL_HREF } from "@/content/academy/brand";
import { COURSES, GROUPS, GROUP_ORDER, courseBySlug, whoText, type Course, type GroupId } from "@/content/academy/courses";
import { LESSON_MINUTES, LONGER_LESSON_MINUTES, money, price } from "@/content/academy/fees";
import { GROUP_TONE, cardLine, pagePhoto } from "@/content/academy/posters";
import { academyCourseLd, academyCourseListLd, academyPageLd } from "@/lib/academy-schema";
import { AUDIENCE_TONE, AudienceTags, Card, CoursePhoto, FactStrip, FeatureCard, GROUP_ACCENT, IconChip, PhotoFrame, Rail, TONE, TickList } from "../blocks";
import { EnrollLink, FaqList, Section, SectionHead, TrialBand, Top, Wrap } from "../bits";
import { CourseArt } from "../course-art";
import { ArrowIcon, BookIcon, CalendarIcon, ClockIcon, CoinIcon, HeartIcon, LayersIcon, PeopleIcon, RepeatIcon, TargetIcon, VideoIcon, ChatIcon } from "../icons";

// The courses hub and one page per course. Each course page answers one search, and says what a lesson is like and how long it takes.

export const COURSES_META = {
  title: "Quran and Islamic Studies Courses Online: Live Lessons for Kids and Adults",
  description: "Every course we teach online: Noorani Qaida, Quran reading, Tajweed, Hifz, Arabic, Tafsir, Seerah, prayer and more. One-to-one or small group, with a free trial.",
  answer: "We teach Quran reading, Tajweed, Hifz, Tafsir, Arabic, Seerah and the basics of worship, one-to-one or in a group of four. Pick a course below, or book the free trial and the teacher will suggest where to start.",
};

const GROUP_ICON: Record<GroupId, ComponentType<{ className?: string }>> = {
  reading: BookIcon,
  memorizing: RepeatIcon,
  understanding: ChatIcon,
  faith: HeartIcon,
};

/** One course in the hub: its own photograph under the group's colour, the Arabic name over it, then a line about the course and who it is for. The whole card is one link. */
function CourseCard({ c }: { c: Course }) {
  const tone = GROUP_TONE[c.group];
  return (
    <li>
      <article className="group relative flex h-full flex-col overflow-hidden rounded-2xl bg-white ring-1 ring-line shadow-[0_22px_44px_-28px_rgba(8,50,63,.55)] transition duration-300 hover:-translate-y-1 hover:shadow-[0_32px_52px_-30px_rgba(8,50,63,.65)]">
        <div className="relative aspect-[16/8] overflow-hidden" style={{ backgroundColor: tone.deep }}>
          <CoursePhoto slug={c.slug} poster={c.poster} className="absolute inset-0 transition-transform duration-500 group-hover:scale-105" />
          <span aria-hidden="true" className="absolute inset-0" style={{ background: `linear-gradient(to top, ${tone.deep} 4%, ${tone.mid}b3 48%, ${tone.mid}33 100%)` }} />
          <CourseArt slug={c.slug} group={c.group} className="absolute bottom-2 end-4 h-[68%] w-auto text-gold drop-shadow-md transition-transform duration-500 group-hover:-translate-y-1" />
          {c.ar && <span lang="ar" dir="rtl" aria-hidden="true" className="arabic-title absolute bottom-3 end-4 text-4xl leading-none text-gold drop-shadow sm:text-5xl">{c.ar}</span>}
          <span aria-hidden="true" className="absolute start-4 top-3.5 rounded-full bg-black/35 px-3 py-1 text-[0.7rem] font-semibold uppercase tracking-[0.18em] text-white backdrop-blur-sm">{GROUPS[c.group].name}</span>
        </div>
        <div className="flex flex-1 flex-col p-5">
          <h3 className="font-display text-2xl leading-tight text-primary-dark">
            <Link href={`/courses/${c.slug}`} className="outline-offset-4 after:absolute after:inset-0 after:content-['']">{c.name}</Link>
          </h3>
          <p className="mt-2 flex-1 leading-relaxed text-ink">{cardLine(c)}</p>
          <AudienceTags who={c.who} minutes={LESSON_MINUTES} className="mt-4" />
          <span aria-hidden="true" className="mt-4 flex items-center gap-2 text-sm font-semibold text-primary group-hover:text-primary-dark">
            View the course <ArrowIcon className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-1" />
          </span>
        </div>
      </article>
    </li>
  );
}

const GROUP_BG = ["acad-warm", "", "acad-cool", ""];

export function CoursesHub({ courses = COURSES }: { courses?: Course[] }) {
  return (
    <>
      <Top crumbs={[{ label: "Courses", path: "/courses" }]} eyebrow="Courses" title="Quran and Islamic studies courses" answer={COURSES_META.answer}>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <Button href={TRIAL_HREF} variant="gold" size="lg">Book a free trial class</Button>
          <EnrollLink />
        </div>
      </Top>

      <section aria-label="Course groups" className="relative z-10 -mt-8 sm:-mt-10">
        <Wrap className="pb-10 sm:pb-14">
          <ul className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4 lg:gap-5">
            {GROUP_ORDER.map((g) => {
              const Icon = GROUP_ICON[g];
              const tone = GROUP_ACCENT[g];
              return (
                <li key={g}>
                  <a href={`#${g}`} className="group relative block h-full overflow-hidden rounded-2xl bg-white p-5 pt-6 ring-1 ring-line shadow-[0_22px_44px_-28px_rgba(8,50,63,.55)] transition duration-300 hover:-translate-y-1">
                    <span aria-hidden="true" className={`absolute inset-x-0 top-0 h-1.5 bg-gradient-to-r ${TONE[tone].bar}`} />
                    <IconChip tone={tone}><Icon className="h-6 w-6" /></IconChip>
                    <span className="mt-4 block font-display text-xl text-primary-dark">{GROUPS[g].name}</span>
                    <span className="mt-2 block text-sm leading-relaxed text-muted">{GROUPS[g].blurb}</span>
                  </a>
                </li>
              );
            })}
          </ul>
        </Wrap>
      </section>

      {GROUP_ORDER.map((g, i) => {
        const Icon = GROUP_ICON[g];
        const tone = GROUP_ACCENT[g];
        return (
          <Section key={g} id={g} className={`scroll-mt-24 ${GROUP_BG[i % GROUP_BG.length]} !py-12 sm:!py-16`}>
            <div className="grid gap-8 lg:grid-cols-[0.5fr_1.5fr] lg:gap-12">
              <div className="lg:sticky lg:top-28 lg:self-start">
                <IconChip tone={tone} size="lg"><Icon className="h-7 w-7" /></IconChip>
                <h2 className="mt-5 text-3xl leading-tight text-primary-dark sm:text-4xl">{GROUPS[g].name}</h2>
                <span aria-hidden="true" className="mt-4 block h-1 w-14 rounded-full bg-gradient-to-r from-gold to-vermilion" />
                <p className="mt-4 text-lg leading-relaxed text-muted">{GROUPS[g].blurb}</p>
              </div>
              <ul className="grid gap-5 sm:grid-cols-2">
                {courses.filter((c) => c.group === g).map((c) => <CourseCard key={c.slug} c={c} />)}
              </ul>
            </div>
          </Section>
        );
      })}

      <TrialBand
        title="Not sure where to start?"
        text="Book the free trial. The teacher listens to the student read, and you leave with a plan: which course, how many lessons a week and what to expect in the first month."
      />
      <JsonLd data={academyPageLd({ path: "/courses", type: "CollectionPage", name: "Quran and Islamic studies courses", description: COURSES_META.description })} />
      <JsonLd data={academyCourseListLd(courses)} />
    </>
  );
}

const WHO: Record<string, string> = { kids: "kids", adults: "adults", sisters: "sisters", newMuslims: "new-muslims" };
const WHO_LABEL: Record<string, string> = { kids: "Kids", adults: "Adults", sisters: "Sisters", newMuslims: "New Muslims" };

export function CoursePage({ course: c }: { course: Course }) {
  const band = c.advanced ? "advanced" : "core";
  const one = money(price("one", band, 2, "USD"), "USD");
  const group = money(price("group", band, 2, "USD"), "USD");
  const next = c.next.map((s) => courseBySlug(s)).filter((x): x is Course => Boolean(x));
  const who = (Object.keys(WHO) as (keyof typeof WHO)[]).filter((k) => c[k as keyof Course]);
  const photo = pagePhoto(`/courses/${c.slug}`, c.poster);
  const facts = [
    { icon: <PeopleIcon className="h-5 w-5" />, tone: "teal" as const, label: "For", value: whoText(c.who) },
    { icon: <ClockIcon className="h-5 w-5" />, tone: "gold" as const, label: "Lesson", value: `${LESSON_MINUTES} minutes, up to ${LONGER_LESSON_MINUTES} on request` },
    { icon: <LayersIcon className="h-5 w-5" />, tone: "plum" as const, label: "Level", value: c.level },
    { icon: <CalendarIcon className="h-5 w-5" />, tone: "teal" as const, label: "Usually takes", value: c.typical },
    { icon: <CoinIcon className="h-5 w-5" />, tone: "rose" as const, label: "Fees", value: `From ${group} a month in a group, ${one} one-to-one` },
  ].filter((f) => f.value);
  const both = c.suits.length > 0 && c.work.length > 0;
  return (
    <>
      <Top
        crumbs={[{ label: "Courses", path: "/courses" }, { label: c.name, path: `/courses/${c.slug}` }]}
        eyebrow={GROUPS[c.group].name}
        title={c.title}
        native={c.ar || undefined}
        photo={c.poster}
        answer={c.answer}
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <Button href={`${TRIAL_HREF}?course=${c.slug}`} variant="gold" size="lg">Book a free {c.name} trial</Button>
          <EnrollLink href={`${ENROLL_HREF}?course=${c.slug}`} label={`Enroll in ${c.name}`} />
        </div>
      </Top>

      <FactStrip facts={facts} />

      {(c.suits.length > 0 || c.work.length > 0) && (
        <Section className="!pt-4 sm:!pt-6">
          <div className={`grid gap-6 lg:gap-8 ${both ? "lg:grid-cols-2" : ""}`}>
            {c.suits.length > 0 && (
              <Card tone="teal" className="sm:p-8 sm:pt-9">
                <div className="flex items-center gap-4">
                  <IconChip tone="teal"><PeopleIcon className="h-6 w-6" /></IconChip>
                  <h2 className="text-2xl leading-tight text-primary-dark sm:text-3xl">Who this course is for</h2>
                </div>
                <TickList className="mt-6" items={c.suits} />
              </Card>
            )}
            {c.work.length > 0 && (
              <div className="khatam relative overflow-hidden rounded-3xl p-6 text-white shadow-[0_34px_60px_-34px_rgba(8,50,63,.8)] sm:p-8">
                <div className="flex items-center gap-4">
                  <IconChip tone="gold"><TargetIcon className="h-6 w-6" /></IconChip>
                  <h2 className="text-2xl leading-tight text-white sm:text-3xl">What you will work on</h2>
                </div>
                <TickList tone="light" className="mt-6" items={c.work} />
              </div>
            )}
          </div>
        </Section>
      )}

      {c.steps && c.steps.items.length > 0 && (
        <Section className="acad-cool">
          <div className="grid gap-10 lg:grid-cols-[0.8fr_1.2fr] lg:gap-16">
            <div className="lg:sticky lg:top-28 lg:self-start">
              <SectionHead eyebrow={c.steps.eyebrow} title={c.steps.title} lead={c.steps.lead} />
              <p className="mt-6 max-w-xl text-sm leading-relaxed text-muted">
                The teacher sets the pace after the free trial and can change the order when a student needs it. Not sure whether one-to-one, a group or another way suits the student?{" "}
                <Link href="/how-it-works#ways-to-learn" className="font-semibold text-primary-dark underline underline-offset-4">See how the ways to learn compare</Link>.
              </p>
            </div>
            <Rail steps={c.steps.items} />
          </div>
        </Section>
      )}

      <Section className="acad-warm">
        <div className="grid items-center gap-10 lg:grid-cols-[0.85fr_1.15fr] lg:gap-14">
          <PhotoFrame photo={photo.key} pos={photo.pos} aspect="aspect-[4/3] lg:aspect-[5/6]" arch caption />
          <div className="space-y-6">
            <SectionHead eyebrow="In the lesson" title={`How ${c.name} is taught`} />
            {c.lesson && (
              <FeatureCard icon={<VideoIcon className="h-6 w-6" />} tone="teal" title="What a lesson looks like">
                <p className="text-lg">{c.lesson}</p>
              </FeatureCard>
            )}
            <FeatureCard icon={<ClockIcon className="h-6 w-6" />} tone="gold" title={c.time ? "How long it takes" : "How long a lesson is"}>
              {c.time && <p className="text-lg">{c.time}</p>}
              <p className={`${c.time ? "mt-3 text-sm text-muted" : "text-lg"}`}>A lesson is {LESSON_MINUTES} minutes. Where a course needs more time, or you ask for it, it can run to {LONGER_LESSON_MINUTES} minutes, priced in proportion. The <Link className="underline underline-offset-4" href="/fees">fees page</Link> has the details.</p>
            </FeatureCard>
          </div>
        </div>
      </Section>

      {c.faq.length > 0 && (
        <Section className="acad-cool">
          <div className="grid gap-10 lg:grid-cols-[0.7fr_1.3fr] lg:gap-16">
            <div className="lg:sticky lg:top-28 lg:self-start">
              <SectionHead eyebrow="Questions" title={`About ${c.name}`} />
            </div>
            <FaqList items={c.faq} variant="cards" />
          </div>
        </Section>
      )}

      {(next.length > 0 || who.length > 0) && (
        <Section className="!py-12 sm:!py-16">
          <div className="grid gap-10 lg:grid-cols-[1.3fr_0.7fr] lg:gap-14">
            {next.length > 0 && (
              <div>
                <h2 className="text-2xl text-primary-dark sm:text-3xl">What students often take next</h2>
                <ul className="mt-5 grid gap-4 sm:grid-cols-2">
                  {next.map((n) => (
                    <li key={n.slug}>
                      <Link href={`/courses/${n.slug}`} className="group flex h-full items-center gap-4 rounded-2xl bg-white p-3 ring-1 ring-line shadow-sm transition duration-200 hover:-translate-y-0.5 hover:shadow-md">
                        <CoursePhoto slug={n.slug} className="h-20 w-20 shrink-0 rounded-xl" />
                        <span className="min-w-0">
                          <span className="block font-display text-lg leading-snug text-primary-dark group-hover:underline group-hover:underline-offset-4">{n.name}</span>
                          <span className="mt-0.5 block text-sm text-muted">{whoText(n.who)}</span>
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {who.length > 0 && (
              <div>
                <h2 className="text-2xl text-primary-dark sm:text-3xl">Who learns it here</h2>
                <ul className="mt-5 flex flex-wrap gap-2.5">
                  {who.map((k) => (
                    <li key={k}>
                      <Link href={`/for/${WHO[k]}`} className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold ring-1 transition-transform duration-200 hover:-translate-y-0.5 ${TONE[AUDIENCE_TONE[WHO[k]] ?? "teal"].soft} ${TONE[AUDIENCE_TONE[WHO[k]] ?? "teal"].ring}`}>
                        {WHO_LABEL[k]} <ArrowIcon className="h-3.5 w-3.5" />
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </Section>
      )}

      <TrialBand href={`${TRIAL_HREF}?course=${c.slug}`} enrollHref={`${ENROLL_HREF}?course=${c.slug}`} />
      <JsonLd data={academyCourseLd(c)} />
      <JsonLd data={academyPageLd({ path: `/courses/${c.slug}`, name: c.title, description: c.description })} />
    </>
  );
}
