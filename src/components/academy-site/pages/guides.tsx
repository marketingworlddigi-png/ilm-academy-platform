import Link from "next/link";
import { JsonLd } from "@/components/json-ld";
import { TRIAL_HREF } from "@/content/academy/brand";
import { courseBySlug } from "@/content/academy/courses";
import { GUIDES, guideBySlug, type AcademyGuide } from "@/content/academy/guides";
import { academyArticleLd, academyPageLd } from "@/lib/academy-schema";
import { Updated, Section, SectionHead, TrialBand, Top } from "../bits";
import { CoursePhoto, Pill, TONE, TocNav, type Tone } from "../blocks";
import { GuidePhotoFill, GuidePhotoFrame } from "../guide-photo";
import { ArrowIcon, ClockIcon } from "../icons";

// Guides for parents and new learners. Each starts with the answer, then gives the detail, then points to the course it leads to.

export const GUIDES_META = {
  title: "Guides for Parents and New Learners: Quran Classes Explained",
  description: "Plain answers to what parents and new students ask: what age to start, how long it takes, whether online lessons are safe, and how to choose a teacher.",
};

const idOf = (h: string) => h.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const TONES: Tone[] = ["teal", "gold", "rose", "plum"];

/** One guide as a card: its own photograph, the title, the answer's first lines and the reading time. */
function GuideCard({ g, tone }: { g: AcademyGuide; tone: Tone }) {
  return (
    <Link href={`/guides/${g.slug}`} className="group relative flex h-full flex-col overflow-hidden rounded-2xl bg-white ring-1 ring-line shadow-[0_22px_44px_-28px_rgba(8,50,63,.55)] transition duration-300 hover:-translate-y-1 hover:shadow-[0_30px_50px_-30px_rgba(8,50,63,.6)]">
      <GuidePhotoFill photo={g.photo} className="aspect-[16/9] w-full" />
      <span aria-hidden="true" className={`h-1.5 w-full bg-gradient-to-r ${TONE[tone].bar}`} />
      <span className="flex flex-1 flex-col p-5 sm:p-6">
        <span className="flex items-center gap-2"><Pill tone={tone}><ClockIcon className="me-1.5 h-3.5 w-3.5" />{g.minutes} minute read</Pill></span>
        <span className="mt-3 block font-display text-xl leading-snug text-primary-dark group-hover:underline group-hover:underline-offset-4 sm:text-[1.4rem]">{g.title}</span>
        <span className="mt-2 block flex-1 leading-relaxed text-ink">{g.description}</span>
        <span className="mt-4 flex items-center gap-2 text-sm font-semibold text-primary group-hover:text-primary-dark">
          Read the guide <ArrowIcon className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-1" />
        </span>
      </span>
    </Link>
  );
}

export function GuidesHub() {
  const [first, ...rest] = GUIDES;
  return (
    <>
      <Top
        crumbs={[{ label: "Guides", path: "/guides" }]}
        eyebrow="Guides"
        title="Guides for parents and new learners"
        answer="Short, plain answers to the questions people ask before they start: how old, how long, how safe and how to choose."
      />
      <Section className="acad-warm">
        <SectionHead eyebrow="Start here" title="Where to begin" lead="If you are not sure which guide to open first, open this one." />
        <Link href={`/guides/${first.slug}`} className="group mt-8 grid overflow-hidden rounded-3xl bg-white ring-1 ring-line shadow-[0_34px_60px_-36px_rgba(8,50,63,.6)] transition duration-300 hover:shadow-[0_40px_64px_-34px_rgba(8,50,63,.65)] lg:grid-cols-[1.05fr_0.95fr]">
          <GuidePhotoFill photo={first.photo} className="aspect-[16/10] w-full lg:aspect-auto lg:min-h-[20rem]" />
          <span className="relative flex flex-col justify-center p-6 sm:p-10">
            <span aria-hidden="true" className="absolute inset-x-0 top-0 h-1.5 bg-gradient-to-r from-primary via-gold to-vermilion lg:inset-y-0 lg:start-0 lg:h-auto lg:w-1.5 lg:bg-gradient-to-b" />
            <Pill tone="teal"><ClockIcon className="me-1.5 h-3.5 w-3.5" />{first.minutes} minute read</Pill>
            <span className="mt-4 block font-display text-2xl leading-snug text-primary-dark group-hover:underline group-hover:underline-offset-4 sm:text-3xl">{first.title}</span>
            <span className="mt-3 block leading-relaxed text-ink">{first.answer}</span>
            <span className="mt-5 flex items-center gap-2 font-semibold text-primary group-hover:text-primary-dark">
              Read the guide <ArrowIcon className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-1" />
            </span>
          </span>
        </Link>
      </Section>
      <Section className="acad-cool">
        <SectionHead eyebrow="More guides" title="Before you book, and after" lead={`${rest.length} more, each one built around a single question.`} />
        <ul className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3 lg:gap-6">
          {rest.map((g, i) => <li key={g.slug}><GuideCard g={g} tone={TONES[(i + 1) % TONES.length]} /></li>)}
        </ul>
        <p className="mt-10"><Updated /></p>
      </Section>
      <TrialBand />
      <JsonLd data={academyPageLd({ path: "/guides", type: "CollectionPage", name: "Guides for parents and new learners", description: GUIDES_META.description })} />
    </>
  );
}

export function GuidePage({ guide: g }: { guide: AcademyGuide }) {
  const courses = g.courses.map((s) => courseBySlug(s)).filter((c): c is NonNullable<typeof c> => Boolean(c));
  const related = g.related.map((s) => guideBySlug(s)).filter((x): x is AcademyGuide => Boolean(x));
  return (
    <>
      <Top
        crumbs={[{ label: "Guides", path: "/guides" }, { label: g.title, path: `/guides/${g.slug}` }]}
        eyebrow={`Guide, ${g.minutes} minute read`}
        title={g.title}
        answer={g.answer}
      />
      <div className="acad-warm">
        <div className="mx-auto grid max-w-6xl gap-10 px-5 py-12 sm:py-16 lg:grid-cols-[15rem_1fr] lg:gap-14">
          <TocNav items={g.blocks.map((b) => ({ id: idOf(b.h), label: b.h }))} />
          <div className="min-w-0">
            <GuidePhotoFrame photo={g.photo} aspect="aspect-[16/9]" />
            <article className="relative mt-7 overflow-hidden rounded-3xl bg-white p-6 pt-9 ring-1 ring-line shadow-[0_34px_60px_-40px_rgba(8,50,63,.55)] sm:p-10 sm:pt-12">
              <span aria-hidden="true" className="absolute inset-x-0 top-0 h-2 bg-gradient-to-r from-primary via-gold to-vermilion" />
              <div className="prose-ilm min-w-0">
                {g.blocks.map((b) => (
                  <section key={b.h} id={idOf(b.h)} className="scroll-mt-28">
                    <h2>{b.h}</h2>
                    {b.p?.map((x) => <p key={x}>{x}</p>)}
                    {b.list && (b.ordered ? <ol>{b.list.map((x) => <li key={x}>{x}</li>)}</ol> : <ul>{b.list.map((x) => <li key={x}>{x}</li>)}</ul>)}
                  </section>
                ))}
              </div>
              <p className="mt-10 border-t border-line pt-5 text-sm text-muted">
                Published by the academy. <Updated className="inline" />
              </p>
            </article>
          </div>
        </div>
      </div>

      {courses.length > 0 && (
        <Section className="acad-cool">
          <SectionHead eyebrow="Courses that help" title="Where this leads" lead="The lessons that cover what this guide talks about." />
          <ul className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {courses.map((c, i) => (
              <li key={c.slug}>
                <Link href={`/courses/${c.slug}`} className="group flex h-full items-stretch overflow-hidden rounded-2xl bg-white ring-1 ring-line shadow-[0_22px_44px_-28px_rgba(8,50,63,.55)] transition duration-300 hover:-translate-y-1">
                  <CoursePhoto slug={c.slug} className="w-28 shrink-0 sm:w-32" />
                  <span className="relative min-w-0 flex-1 p-4 sm:p-5">
                    <span aria-hidden="true" className={`absolute inset-y-0 start-0 w-1 bg-gradient-to-b ${TONE[TONES[i % TONES.length]].bar}`} />
                    <span className="block font-display text-lg leading-snug text-primary-dark group-hover:underline group-hover:underline-offset-4">{c.title}</span>
                    <span className="mt-2 flex items-center gap-2 text-sm font-semibold text-primary">View the course <ArrowIcon className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-1" /></span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </Section>
      )}

      {related.length > 0 && (
        <Section className="acad-warm">
          <SectionHead eyebrow="Keep reading" title="Related guides" />
          <ul className="mt-8 grid gap-5 sm:grid-cols-2 lg:gap-6">
            {related.map((r, i) => <li key={r.slug}><GuideCard g={r} tone={TONES[(i + 2) % TONES.length]} /></li>)}
          </ul>
        </Section>
      )}
      <TrialBand href={TRIAL_HREF} />
      <JsonLd data={academyArticleLd({ path: `/guides/${g.slug}`, headline: g.title, description: g.description })} />
    </>
  );
}
