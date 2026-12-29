import Link from "next/link";
import type { ReactNode } from "react";
import { JsonLd } from "@/components/json-ld";
import { Button } from "@/components/ui";
import { ENROLL_HREF, TRIAL_HREF, contact } from "@/content/academy/brand";
import { COURSES } from "@/content/academy/courses";
import { siteCourses } from "@/lib/site-courses-live";
import { siteReferral } from "@/lib/site-referral-live";
import { referralBoxHidden } from "@/modules/academy-platform/site-referral";
import { ALL_FAQ, FAQ_GROUPS } from "@/content/academy/faq";
import { FEE_NOTES, GROUP_MAX, INCLUDED, LESSON_MINUTES, REFUND, TERMS, TERM_PLAN, TRIAL, money, price, termMonthly, termSaving, termTotal } from "@/content/academy/fees";
import { COMPARE } from "@/content/academy/compare";
import { ABOUT, CONTACT, HOW, POLICIES, TEACHERS, type Policy } from "@/content/academy/policies";
import { academyFaqLd, academyPageLd } from "@/lib/academy-schema";
import { Callout, Card, ChecklistPanel, ExampleWeek, FeatureCard, FormCard, IconChip, MinusList, PhotoBand, PhotoFrame, Rail, TickList, TileLink, TocNav } from "../blocks";
import { ContactLines, EnrollLink, FaqList, Section, SectionHead, TrialBand, Top } from "../bits";
import { CompareTable } from "../compare-table";
import { FeeTable } from "../fee-table";
import { ContactForm, TrialForm } from "../forms";
import { ArrowIcon, BookIcon, CalendarIcon, ChatIcon, CheckIcon, ClockIcon, CoinIcon, InfoIcon, LockIcon, MailIcon, PeopleIcon, RepeatIcon, ShieldIcon, SwapIcon, UserIcon } from "../icons";

// The pages that explain how the academy works: fees, the free trial, teachers, how it works, about, questions, contact and the policies.

export const FEES_META = {
  title: `Online Quran Class Fees: Plans from ${money(price("group", "core", 2, "USD"), "USD")} a Month, in USD, GBP and CAD`,
  description: "Clear monthly fees for live Quran lessons, one-to-one or in a group of four, in US dollars, British pounds, Canadian dollars, euros and Australian dollars. Free trial, no contract.",
};

export function FeesPage() {
  const small = money(price("group", "core", 2, "USD"), "USD");
  const oneToOne = money(price("one", "core", 2, "USD"), "USD");
  const advanced = COURSES.filter((c) => c.advanced).map((c) => c.name);
  // One worked example, in US dollars, for a child on three one-to-one lessons a week. Every figure comes from the same functions as the table above.
  const eg = price("one", "core", 3, "USD");
  return (
    <>
      <Top
        crumbs={[{ label: "Fees", path: "/fees" }]}
        eyebrow="Fees"
        title="Online Quran class fees"
        answer={`Plans start at ${small} a month for a small group and ${oneToOne} a month for one-to-one lessons, at two ${LESSON_MINUTES}-minute lessons a week. More lessons a week cost more, and every price is shown in US dollars, British pounds, Canadian dollars, euros and Australian dollars.`}
      />
      <Section className="!pt-10 sm:!pt-14">
        <FeeTable />
        <Callout className="mt-8" icon={<InfoIcon className="h-5 w-5" />} tone="gold">
          The second table is for {advanced.slice(0, -1).join(", ")} and {advanced[advanced.length - 1]}, where the teacher spends longer preparing each lesson.
        </Callout>
        <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
          <EnrollLink tone="light" />
          <Link href={TRIAL_HREF} className="inline-flex items-center gap-2 font-semibold text-primary underline underline-offset-4 hover:text-primary-dark sm:ms-3">
            Or start with a free trial class <ArrowIcon className="h-4 w-4" />
          </Link>
        </div>
      </Section>

      <Section id="term-plans" className="acad-cool scroll-mt-24">
        <div className="grid gap-10 lg:grid-cols-[0.9fr_1.1fr] lg:gap-14">
          <div>
            <SectionHead eyebrow={TERM_PLAN.eyebrow} title={TERM_PLAN.title} lead={TERM_PLAN.lead} />
            <div className="mt-8 overflow-hidden rounded-2xl bg-white ring-1 ring-line shadow-[0_24px_50px_-34px_rgba(8,50,63,.5)]">
              <p className="bg-primary-dark px-5 py-3 text-sm leading-snug text-white/85">
                Example: three one-to-one lessons a week, at {money(eg, "USD")} a month on the monthly plan. The same sums work for any plan in the table.
              </p>
              <dl className="divide-y divide-line">
                <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-5 py-4">
                  <dt className="font-semibold text-ink">Monthly</dt>
                  <dd className="font-display text-2xl text-primary-dark">{money(eg, "USD")} <span className="font-sans text-sm font-medium text-muted">a month</span></dd>
                </div>
                {TERMS.map((t) => (
                  <div key={t.id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 bg-gold/[0.12] px-5 py-4">
                    <dt className="font-semibold text-ink">
                      {t.months} months <span className="ms-1 rounded-full bg-primary-dark px-2.5 py-0.5 align-middle text-xs font-semibold text-gold">{t.percentOff}% off</span>
                    </dt>
                    <dd className="text-right">
                      <span className="font-display text-2xl text-primary-dark">{money(termTotal(eg, t), "USD")}</span>
                      <span className="block text-sm text-muted">once, about {money(termMonthly(eg, t), "USD")} a month, {money(termSaving(eg, t), "USD")} kept</span>
                    </dd>
                  </div>
                ))}
              </dl>
            </div>
          </div>
          <div>
            <h3 className="text-xl text-primary-dark sm:text-2xl">What a term plan adds</h3>
            <TickList className="mt-5" items={TERM_PLAN.lines} />
            <p className="mt-6 leading-relaxed text-ink">{TERM_PLAN.open}</p>
            <p className="mt-3 leading-relaxed text-muted">{TERM_PLAN.start}</p>
            <p className="mt-6">
              <Link href={TRIAL_HREF} className="inline-flex items-center gap-2 font-semibold text-primary underline underline-offset-4 hover:text-primary-dark">
                Book the free trial first <ArrowIcon className="h-4 w-4" />
              </Link>
            </p>
          </div>
        </div>
      </Section>

      <Section className="acad-warm">
        <div className="grid gap-6 lg:grid-cols-2 lg:gap-8">
          <Card tone="teal" className="sm:p-8 sm:pt-9">
            <div className="flex items-center gap-4">
              <IconChip tone="teal"><CheckIcon className="h-6 w-6" /></IconChip>
              <h2 className="text-2xl leading-tight text-primary-dark sm:text-3xl">What the fee includes</h2>
            </div>
            <TickList className="mt-6" items={INCLUDED} />
          </Card>
          <Card tone="gold" className="sm:p-8 sm:pt-9">
            <div className="flex items-center gap-4">
              <IconChip tone="gold"><InfoIcon className="h-6 w-6" /></IconChip>
              <h2 className="text-2xl leading-tight text-primary-dark sm:text-3xl">Things worth knowing</h2>
            </div>
            <ul className="mt-6 space-y-3.5 leading-relaxed text-ink">
              {[...FEE_NOTES, `A group has at most ${GROUP_MAX} students, so each one still reads in every lesson.`].map((n) => (
                <li key={n} className="flex gap-3">
                  <span aria-hidden="true" className="mt-2.5 h-2 w-2 shrink-0 rotate-45 bg-gold" />
                  <span>{n}</span>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </Section>

      <Section>
        <div className="grid gap-6 lg:grid-cols-2 lg:gap-8">
          <div id="trial" className="relative scroll-mt-28 overflow-hidden rounded-3xl bg-gradient-to-br from-gold to-[#e8951a] p-6 text-ink shadow-[0_30px_54px_-30px_rgba(154,90,0,.8)] sm:p-9">
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-ink/70">The trial</p>
            <h2 className="mt-2 text-3xl leading-tight text-ink sm:text-4xl">The first lesson is free</h2>
            <TickList tone="ink" className="mt-6" items={TRIAL.lines} />
            <p className="mt-8">
              <Link href={TRIAL_HREF} className="inline-flex items-center gap-2 rounded-[10px] bg-primary-dark px-6 py-3 text-base font-semibold text-white shadow-md transition-colors hover:bg-ink">
                Book a free trial class <ArrowIcon className="h-4 w-4" />
              </Link>
            </p>
          </div>
          <div id="refunds" className="khatam relative scroll-mt-28 overflow-hidden rounded-3xl p-6 text-white shadow-[0_34px_60px_-34px_rgba(8,50,63,.8)] sm:p-9">
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-gold">Refunds</p>
            <h2 className="mt-2 text-3xl leading-tight text-white sm:text-4xl">If it is not right, you get your money back</h2>
            <TickList tone="light" className="mt-6" items={REFUND.lines} />
            <p className="mt-8">
              <Link href="/refunds" className="inline-flex items-center gap-2 font-semibold text-gold underline underline-offset-4 hover:text-white">
                Read the full refund and cancellation policy <ArrowIcon className="h-4 w-4" />
              </Link>
            </p>
          </div>
        </div>
      </Section>

      <Section className="acad-cool">
        <div className="grid gap-10 lg:grid-cols-[0.7fr_1.3fr] lg:gap-16">
          <div className="lg:sticky lg:top-28 lg:self-start">
            <SectionHead eyebrow="Questions" title="About paying" />
          </div>
          <FaqList items={FAQ_GROUPS.find((g) => g.id === "money")?.items ?? []} variant="cards" />
        </div>
      </Section>
      <TrialBand />
      <JsonLd data={academyPageLd({ path: "/fees", name: "Online Quran class fees", description: FEES_META.description })} />
    </>
  );
}

export const TRIAL_META = {
  title: "Book a Free Online Quran Trial Class: No Card Needed",
  description: "Book one free 30-minute Quran lesson with a live teacher. Choose a male or female teacher, a time in your time zone and a course. No card, no obligation.",
};

export async function FreeTrialPage({ course, referral }: { course?: string; referral?: string }) {
  const [courses, program] = await Promise.all([siteCourses(), siteReferral()]);
  const showReferral = !referralBoxHidden(program);
  const known = courses.some((c) => c.slug === course) ? course : undefined;
  return (
    <>
      <Top
        crumbs={[{ label: "Free trial", path: "/free-trial" }]}
        eyebrow="Free trial class"
        title="Book a free trial class"
        answer={`One free ${TRIAL.minutes}-minute lesson with a live teacher. Fill in the form and we reply, usually within one working day, with a time in your time zone and the name of the teacher.`}
      />
      <Section className="acad-warm !pt-12 sm:!pt-16">
        <div className="grid gap-12 lg:grid-cols-[0.8fr_1.2fr] lg:gap-14">
          <div className="lg:sticky lg:top-28 lg:self-start">
            <SectionHead eyebrow="What happens next" title="From this form to your first lesson" />
            <ul className="mt-6 flex flex-wrap gap-2.5">
              {["No card needed", `${TRIAL.minutes} minutes`, "Reply within one working day"].map((t) => (
                <li key={t} className="inline-flex items-center gap-2 rounded-full bg-white py-2 pe-4 ps-2.5 text-sm font-semibold text-primary-dark shadow-sm ring-1 ring-line">
                  <span className="grid h-6 w-6 place-items-center rounded-full bg-primary text-white"><CheckIcon className="h-3.5 w-3.5" /></span>
                  {t}
                </li>
              ))}
            </ul>
            <div className="mt-8">
              <Rail steps={HOW.steps.slice(0, 4).map((s) => ({ h: s.h, p: s.p }))} />
            </div>
            <p className="mt-8 text-sm text-muted">Prefer to ask a question first? <Link className="font-semibold text-primary underline underline-offset-4" href="/contact">Write to us</Link>.</p>
          </div>
          <FormCard title="Tell us who is learning" lead="We reply with a lesson time in your time zone and the name of the teacher.">
            <TrialForm defaultCourse={known} courses={courses} referral={showReferral ? referral : undefined} showReferral={showReferral} />
          </FormCard>
        </div>
      </Section>
      <JsonLd data={academyPageLd({ path: "/free-trial", name: "Book a free trial class", description: TRIAL_META.description })} />
    </>
  );
}

export const ENROLL_META = {
  title: "Enroll in Online Quran Classes for Kids and Adults",
  description: "Enroll in live online Quran lessons, one-to-one or in a small group, with a male or female teacher. Send the form and we reply with a plan, the fee in your currency and first class times.",
};

const ENROLL_STEPS = [
  { h: "Send this form", p: "Who is learning, the course, the format and the days and times that suit you, in your own time zone." },
  { h: "We reply with a plan", p: "The course, the lessons each week, the teacher and the monthly fee in US dollars, British pounds, Canadian dollars, euros or Australian dollars." },
  { h: "You confirm", p: "Nothing starts until you say yes. If a part of the plan does not suit you, we change it." },
  { h: "Classes begin", p: "Your teacher meets the student on video at the agreed time, and the same slot is kept each week." },
];

export async function EnrollPage({ course, referral }: { course?: string; referral?: string }) {
  const [courses, program] = await Promise.all([siteCourses(), siteReferral()]);
  const showReferral = !referralBoxHidden(program);
  const known = courses.some((c) => c.slug === course) ? course : undefined;
  return (
    <>
      <Top
        crumbs={[{ label: "Enroll", path: ENROLL_HREF }]}
        eyebrow="Enroll now"
        title="Enroll in online Quran classes"
        answer="Tell us who is learning, the course and the times that suit you. We reply, usually within one working day, with a plan, the fee in your currency and the first class times. Sending this form does not charge you."
      />
      <Section className="acad-warm !pt-12 sm:!pt-16">
        <div className="grid gap-12 lg:grid-cols-[0.8fr_1.2fr] lg:gap-14">
          <div className="lg:sticky lg:top-28 lg:self-start">
            <SectionHead eyebrow="What happens next" title="From this form to the first class" />
            <ul className="mt-6 flex flex-wrap gap-2.5">
              {["No payment on this page", "Fees in USD, GBP or CAD", "Reply within one working day"].map((t) => (
                <li key={t} className="inline-flex items-center gap-2 rounded-full bg-white py-2 pe-4 ps-2.5 text-sm font-semibold text-primary-dark shadow-sm ring-1 ring-line">
                  <span className="grid h-6 w-6 place-items-center rounded-full bg-primary text-white"><CheckIcon className="h-3.5 w-3.5" /></span>
                  {t}
                </li>
              ))}
            </ul>
            <div className="mt-8">
              <Rail steps={ENROLL_STEPS} />
            </div>
            <p className="mt-8 text-sm text-muted">
              Would you like to meet a teacher first? <Link className="font-semibold text-primary underline underline-offset-4" href={TRIAL_HREF}>Book a free trial class</Link>. Or see the <Link className="font-semibold text-primary underline underline-offset-4" href="/fees">fees</Link>.
            </p>
          </div>
          <FormCard title="Tell us who is enrolling" lead="We reply with a plan, the fee and the first class times.">
            <TrialForm defaultCourse={known} intent="enroll" courses={courses} referral={showReferral ? referral : undefined} showReferral={showReferral} />
          </FormCard>
        </div>
      </Section>
      <JsonLd data={academyPageLd({ path: ENROLL_HREF, name: "Enroll in online Quran classes", description: ENROLL_META.description })} />
    </>
  );
}

const CHOICE_ICON = [PeopleIcon, RepeatIcon, SwapIcon, UserIcon] as const;
const CHOICE_TONE = ["teal", "gold", "rose", "plum"] as const;

export function TeachersPage() {
  return (
    <>
      <Top crumbs={[{ label: "Teachers", path: "/teachers" }]} eyebrow="Teachers" title="Our Quran teachers" answer={TEACHERS.lead} />
      <Section className="acad-warm">
        <div className="grid gap-10 lg:grid-cols-[1fr_1.05fr] lg:gap-14">
          <div>
            <SectionHead eyebrow="Your choice" title="What you can ask for" />
            <ul className="mt-8 space-y-4">
              {TEACHERS.choose.map((c, i) => {
                const Icon = CHOICE_ICON[i] ?? PeopleIcon;
                return (
                  <li key={c.h}>
                    <FeatureCard icon={<Icon className="h-6 w-6" />} tone={CHOICE_TONE[i] ?? "teal"} title={c.h}>{c.p}</FeatureCard>
                  </li>
                );
              })}
            </ul>
          </div>
          <ChecklistPanel className="lg:self-start" count={TEACHERS.vetting.length} heading="checks on every teacher, from the first recitation to the first month" items={TEACHERS.vetting} />
        </div>
      </Section>

      <PhotoBand photo="wazirKhan" label="How teachers are chosen">
        <div className="max-w-2xl">
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-gold">Chosen one by one</p>
          <p className="mt-3 font-display text-3xl leading-snug text-white sm:text-4xl">Every teacher is chosen one by one, and you are told their name before the first lesson.</p>
        </div>
      </PhotoBand>

      <TrialBand />
      <JsonLd data={academyPageLd({ path: "/teachers", name: "Our Quran teachers", description: TEACHERS.description })} />
    </>
  );
}

export function HowPage() {
  return (
    <>
      <Top crumbs={[{ label: "How it works", path: "/how-it-works" }]} eyebrow="How it works" title="How online Quran classes work" answer={HOW.lead} />
      <Section>
        <div className="grid gap-10 lg:grid-cols-[0.8fr_1.2fr] lg:gap-14">
          <div className="space-y-8 lg:sticky lg:top-28 lg:self-start">
            <SectionHead eyebrow="Step by step" title="From the booking form to regular lessons" />
            <div className="khatam relative overflow-hidden rounded-3xl p-6 text-white shadow-[0_34px_60px_-34px_rgba(8,50,63,.8)] sm:p-8">
              <div className="flex items-center gap-4">
                <IconChip tone="gold"><CheckIcon className="h-6 w-6" /></IconChip>
                <h2 className="text-2xl leading-tight text-white">What you need for a lesson</h2>
              </div>
              <TickList tone="light" className="mt-5" items={HOW.needs} />
            </div>
          </div>
          <Rail steps={HOW.steps.map((s) => ({ h: s.h, p: s.p }))} />
        </div>
      </Section>

      <Section className="acad-warm">
        <div className="grid items-start gap-10 lg:grid-cols-2 lg:gap-14">
          <div>
            <SectionHead eyebrow="A week" title="What a week can look like" />
            <ExampleWeek />
          </div>
          <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-gold to-[#e8951a] p-6 text-ink shadow-[0_30px_54px_-30px_rgba(154,90,0,.8)] sm:p-9 lg:mt-24">
            <IconChip tone="teal" size="lg"><CoinIcon className="h-7 w-7" /></IconChip>
            <h2 className="mt-5 text-3xl leading-tight text-ink sm:text-4xl">Choosing a plan</h2>
            <p className="mt-3 text-lg leading-relaxed">Most families start with three or four lessons a week and adjust after the first month. The fees page lists every plan.</p>
            <p className="mt-6">
              <Link href="/fees" className="inline-flex items-center gap-2 rounded-[10px] bg-primary-dark px-6 py-3 text-base font-semibold text-white shadow-md transition-colors hover:bg-ink">
                See the fees <ArrowIcon className="h-4 w-4" />
              </Link>
            </p>
          </div>
        </div>
      </Section>
      <Section id="ways-to-learn" className="acad-cool scroll-mt-24">
        <SectionHead eyebrow={COMPARE.eyebrow} title={COMPARE.title} lead={COMPARE.lead} />
        <div className="mt-10">
          <CompareTable />
        </div>
        <p className="mt-6 max-w-3xl text-lg leading-relaxed text-muted">{COMPARE.foot}</p>
      </Section>
      <TrialBand />
      <JsonLd data={academyPageLd({ path: "/how-it-works", name: "How online Quran classes work", description: HOW.description })} />
    </>
  );
}

export function AboutPage() {
  const [first, ...rest] = ABOUT.paras;
  return (
    <>
      <Top crumbs={[{ label: "About", path: "/about" }]} eyebrow="About" title="About the academy" answer={ABOUT.lead} />
      <Section>
        <div className="grid items-center gap-12 lg:grid-cols-[1.15fr_0.85fr] lg:gap-16">
          <div>
            <p className="font-display text-2xl leading-snug text-primary-dark sm:text-[1.9rem]">{first}</p>
            <span aria-hidden="true" className="mt-6 block h-1 w-16 rounded-full bg-gradient-to-r from-gold to-vermilion" />
            <div className="mt-6 space-y-5 text-lg leading-relaxed text-ink">
              {rest.map((p) => <p key={p}>{p}</p>)}
            </div>
          </div>
          <PhotoFrame photo="badshahiArch" aspect="aspect-[0.8]" arch caption />
        </div>
      </Section>

      <Section className="acad-warm">
        <div className="grid gap-6 lg:grid-cols-2 lg:gap-8">
          <div className="khatam relative overflow-hidden rounded-3xl p-6 text-white shadow-[0_34px_60px_-34px_rgba(8,50,63,.8)] sm:p-9">
            <div className="flex items-center gap-4">
              <IconChip tone="gold"><ShieldIcon className="h-6 w-6" /></IconChip>
              <h2 className="text-2xl leading-tight text-white sm:text-3xl">What you can count on</h2>
            </div>
            <TickList tone="light" className="mt-6" items={ABOUT.promises} />
          </div>
          <Card tone="rose" className="sm:p-9 sm:pt-10">
            <div className="flex items-center gap-4">
              <IconChip tone="rose"><InfoIcon className="h-6 w-6" /></IconChip>
              <h2 className="text-2xl leading-tight text-primary-dark sm:text-3xl">What we do not promise</h2>
            </div>
            <MinusList className="mt-6" items={ABOUT.notPromises} />
          </Card>
        </div>
      </Section>
      <TrialBand />
      <JsonLd data={academyPageLd({ path: "/about", type: "AboutPage", name: "About the academy", description: ABOUT.description })} />
    </>
  );
}

export const FAQ_META = {
  title: "Online Quran Classes FAQ: Trial, Fees, Teachers and Safety",
  description: "Answers to the questions parents and new students ask before booking online Quran lessons: the free trial, fees, male and female teachers, safety and refunds.",
};

export function FaqPage() {
  return (
    <>
      <Top
        crumbs={[{ label: "Questions", path: "/faq" }]}
        eyebrow="Questions"
        title="Questions before you book"
        answer="Short answers to what parents and new students ask first. If yours is not here, write to us and we reply within one working day."
      />
      <Section className="acad-cool !pt-10 sm:!pt-14">
        <div className="grid gap-10 lg:grid-cols-[0.34fr_1fr] lg:gap-14">
          <div className="space-y-6 lg:sticky lg:top-28 lg:self-start">
            <TocNav title="Jump to" items={FAQ_GROUPS.map((g) => ({ id: g.id, label: g.title }))} />
            <div className="khatam relative hidden overflow-hidden rounded-3xl p-6 text-white shadow-[0_30px_54px_-32px_rgba(8,50,63,.85)] lg:block">
              <p className="font-display text-xl leading-snug text-white">Still unsure? Try one lesson and see.</p>
              <p className="mt-2 text-sm leading-relaxed text-white/75">One free 30-minute lesson, no card needed.</p>
              <p className="mt-4 flex flex-wrap items-center gap-3"><Button href={TRIAL_HREF} variant="gold">Book a free trial class</Button><Link href={ENROLL_HREF} className="text-sm font-semibold text-gold underline underline-offset-4 hover:text-white">Enroll now</Link></p>
            </div>
          </div>
          <div className="space-y-14">
            {FAQ_GROUPS.map((g, i) => (
              <div key={g.id} id={g.id} className="scroll-mt-28">
                <h2 className="flex items-center gap-4 text-2xl text-primary-dark sm:text-3xl">
                  <span aria-hidden="true" className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-primary-dark font-display text-lg text-gold">{i + 1}</span>
                  {g.title}
                </h2>
                <FaqList className="mt-5" items={g.items} schema={false} variant="cards" />
              </div>
            ))}
          </div>
        </div>
      </Section>
      <TrialBand title="Still not sure? Try one lesson" />
      <JsonLd data={academyFaqLd(ALL_FAQ)} />
      <JsonLd data={academyPageLd({ path: "/faq", name: "Questions before you book", description: FAQ_META.description })} />
    </>
  );
}

function QuickLink({ href, icon, title, note }: { href: string; icon: ReactNode; title: string; note: string }) {
  return (
    <Link href={href} className="group flex items-center gap-4 rounded-2xl bg-white p-4 ring-1 ring-line shadow-sm transition duration-200 hover:-translate-y-0.5 hover:shadow-md">
      <IconChip tone="teal" size="sm">{icon}</IconChip>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold text-primary-dark group-hover:underline group-hover:underline-offset-4">{title}</span>
        <span className="block text-sm text-muted">{note}</span>
      </span>
      <ArrowIcon className="h-4 w-4 shrink-0 text-gold-deep transition-transform duration-200 group-hover:translate-x-1" />
    </Link>
  );
}

export function ContactPage() {
  const c = contact();
  const hasContact = Boolean(c.email || c.whatsapp);
  return (
    <>
      <Top crumbs={[{ label: "Contact", path: "/contact" }]} eyebrow="Contact" title="Ask us a question" answer={CONTACT.lead} />
      <Section className="acad-warm !pt-12 sm:!pt-16">
        <div className="grid gap-10 lg:grid-cols-[0.8fr_1.2fr] lg:gap-14">
          <div className="space-y-6 lg:sticky lg:top-28 lg:self-start">
            <SectionHead eyebrow="Before you write" title="The answer may already be here" />
            <div className="space-y-3">
              <QuickLink href="/faq" icon={<ChatIcon className="h-5 w-5" />} title="Questions page" note="What parents and new students ask first" />
              <QuickLink href="/fees" icon={<CoinIcon className="h-5 w-5" />} title="Fees page" note="Every plan, in five currencies" />
              <QuickLink href="/teachers" icon={<UserIcon className="h-5 w-5" />} title="Teachers page" note="How teachers are chosen, male or female" />
              <QuickLink href={TRIAL_HREF} icon={<CalendarIcon className="h-5 w-5" />} title="Free trial form" note="The quickest way to start" />
            </div>
            {hasContact && (
              <Card tone="gold">
                <div className="flex items-center gap-3.5">
                  <IconChip tone="gold" size="sm"><MailIcon className="h-5 w-5" /></IconChip>
                  <h2 className="font-display text-xl text-primary-dark">Write to us directly</h2>
                </div>
                <ContactLines className="mt-4 text-ink" />
              </Card>
            )}
          </div>
          <FormCard title="Send a message" lead="We reply within one working day.">
            <ContactForm />
          </FormCard>
        </div>
      </Section>
      <JsonLd data={academyPageLd({ path: "/contact", type: "ContactPage", name: "Contact", description: CONTACT.description })} />
    </>
  );
}

const POLICY_ICON: Record<string, typeof ShieldIcon> = { safeguarding: ShieldIcon, privacy: LockIcon, terms: BookIcon, refunds: CoinIcon };
const POLICY_TONE: Record<string, "teal" | "gold" | "rose" | "plum"> = { safeguarding: "teal", privacy: "plum", terms: "gold", refunds: "rose" };
const idOf = (h: string) => h.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");

export function PolicyPage({ policy: p }: { policy: Policy }) {
  const others = POLICIES.filter((x) => x.slug !== p.slug);
  return (
    <>
      <Top crumbs={[{ label: p.title, path: `/${p.slug}` }]} eyebrow="Policy" title={p.title} answer={p.lead} />
      <Section className="acad-warm !pt-12 sm:!pt-16">
        <div className="grid gap-8 lg:grid-cols-[15rem_1fr] lg:gap-12">
          <TocNav items={p.blocks.map((b) => ({ id: idOf(b.h), label: b.h }))} />
          <article className="relative overflow-hidden rounded-3xl bg-white p-6 pt-9 ring-1 ring-line shadow-[0_28px_52px_-34px_rgba(8,50,63,.55)] sm:p-10 sm:pt-12">
            <span aria-hidden="true" className="absolute inset-x-0 top-0 h-2 bg-gradient-to-r from-primary via-gold to-vermilion" />
            <div className="space-y-10">
              {p.blocks.map((b, i) => (
                <div key={b.h} id={idOf(b.h)} className="scroll-mt-28">
                  <h2 className="flex items-start gap-3.5 text-2xl leading-snug text-primary-dark">
                    <span aria-hidden="true" className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-full bg-gold/20 font-display text-base text-gold-deep">{i + 1}</span>
                    {b.h}
                  </h2>
                  {b.p && <p className="mt-3 text-lg leading-relaxed text-ink sm:ps-[2.875rem]">{b.p}</p>}
                  {b.list && (
                    <ul className="mt-3 space-y-2.5 text-lg leading-relaxed text-ink sm:ps-[2.875rem]">
                      {b.list.map((l) => (
                        <li key={l} className="flex gap-3">
                          <span aria-hidden="true" className="mt-3 h-2 w-2 shrink-0 rotate-45 bg-gold" />
                          <span>{l}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              ))}
            </div>
          </article>
        </div>
      </Section>

      <Section className="!py-12 sm:!py-16">
        <SectionHead eyebrow="Also read" title="The other policies" />
        <ul className="mt-8 grid gap-4 sm:grid-cols-3 lg:gap-5">
          {others.map((o) => {
            const Icon = POLICY_ICON[o.slug] ?? ShieldIcon;
            return (
              <li key={o.slug}>
                <TileLink href={`/${o.slug}`} tone={POLICY_TONE[o.slug] ?? "teal"} icon={<Icon className="h-6 w-6" />} title={o.title} />
              </li>
            );
          })}
        </ul>
        <Callout className="mt-8" icon={<ClockIcon className="h-5 w-5" />} tone="teal" title="A question about this page?">
          Write to us through the <Link className="font-semibold text-primary underline underline-offset-4" href="/contact">contact page</Link> and we reply within one working day.
        </Callout>
      </Section>
      <JsonLd data={academyPageLd({ path: `/${p.slug}`, name: p.title, description: p.description })} />
    </>
  );
}
