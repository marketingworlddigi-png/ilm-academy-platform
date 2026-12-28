import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { href, isLocale } from "@/lib/i18n/config";
import { getT } from "@/lib/i18n/t";
import { rich } from "@/lib/i18n/rich";
import { alternatesFor } from "@/lib/seo";
import { CATEGORIES, PROGRAMS, programBySlug, programsIn } from "@/content/programs";
import { SectionHead } from "@/components/page-hero";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { ProgramThumb } from "@/components/program-thumb";
import { Button } from "@/components/ui";
import { CtaBand } from "@/components/cta-band";
import { JsonLd } from "@/components/json-ld";
import { faqLd, webPageLd } from "@/lib/schema";
import { isAcademyMode } from "@/lib/site-mode";
import { academyMeta } from "@/components/academy-site/meta";
import { CoursePage } from "@/components/academy-site/pages/courses";
import { COURSES as ACADEMY_COURSES } from "@/content/academy/courses";
import { siteCourseBySlug as academyCourse } from "@/lib/site-courses-live";

export const generateStaticParams = () => (isAcademyMode() ? ACADEMY_COURSES.map((c) => ({ slug: c.slug })) : PROGRAMS.map((p) => ({ slug: p.slug })));

export async function generateMetadata({ params }: PageProps<"/[locale]/programs/[slug]">): Promise<Metadata> {
  if (isAcademyMode()) {
    const c = await academyCourse((await params).slug);
    return c ? academyMeta({ path: `/courses/${c.slug}`, title: c.seoTitle, description: c.description }) : {};
  }
  const { locale, slug } = await params;
  const p = programBySlug(slug);
  if (!isLocale(locale) || !p) return { title: "Not found", robots: { index: false } };
  const t = getT(locale);
  return {
    title: t("{name}: course topic, what it covers and who it suits", { name: t(p.name) }),
    description: t(p.blurb),
    alternates: alternatesFor(locale, `/programs/${p.slug}`),
  };
}

export default async function ProgramPage({ params }: PageProps<"/[locale]/programs/[slug]">) {
  if (isAcademyMode()) {
    const c = await academyCourse((await params).slug);
    if (!c) notFound();
    return <CoursePage course={c} />;
  }
  const { locale, slug } = await params;
  const p = programBySlug(slug);
  if (!isLocale(locale) || !p) notFound();
  const t = getT(locale);
  const name = t(p.name);
  const cat = CATEGORIES[p.cat];
  const more = programsIn(p.cat).filter((x) => x.slug !== p.slug);
  const steps = [
    [t("Choose an academy"), t("Courses are published by approved academies. Open the course list to compare teachers, schedules and terms.")],
    [t("Join and learn"), t("Join the course you picked. Its lessons, notes and quizzes are waiting for you in your account.")],
    [t("Finish and get a certificate"), t("Complete the lessons and, where the academy offers one, receive a completion certificate anyone can verify online. It records a course completed; it is not a board qualification.")],
  ] as const;
  const faq = [
    { q: t("Who teaches this course?"), a: t("The teachers of the academy that publishes it. Open a course to see who the academy is before you join.") },
    { q: t("How long will it take?"), a: t("It depends on where you start and how fast you go. The duration shown is typical for this kind of course; the academy sets the real schedule.") },
    { q: t("Do I have to pay?"), a: t("Some courses are free and some are paid. Each course page shows its terms before you join.") },
    { q: t("Is the certificate a qualification?"), a: t("No. A completion certificate records that you finished a course on Ilm Academy. It is not a board qualification or an ijazah.") },
  ];
  const facts = [
    [t("Typical duration"), t(p.duration)],
    [t("Class length"), t(p.session)],
    [t("Suited to"), t(p.who)],
    [t("Group"), t(cat.name)],
  ] as const;

  return (
    <main>
      <JsonLd data={webPageLd({ locale, path: `/programs/${p.slug}`, name: t("{name}: course topic, what it covers and who it suits", { name }), description: t(p.blurb) })} />
      <JsonLd data={faqLd(locale, faq)} />

      <section className="khatam page-hero text-white">
        <div className="mx-auto max-w-6xl px-5">
          <Breadcrumbs tone="dark" crumbs={[{ label: t("Home"), path: href(locale) }, { label: t("Course topics"), path: href(locale, "/programs") }, { label: name, path: href(locale, `/programs/${p.slug}`) }]} />
          <div className="mt-8 grid items-center gap-x-14 gap-y-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,27rem)]">
            <div className="order-2 lg:order-1">
              <p className="rise flex items-center gap-4 text-xs font-semibold uppercase tracking-[0.3em] text-gold"><span aria-hidden="true" className="grow-x h-px w-14 bg-gold" />{t("Course topic")}</p>
              <h1 className="rise mt-4" style={{ "--i": 1 } as React.CSSProperties}>{name}</h1>
              <p className="quick-answer rise mt-4 max-w-xl text-lg leading-relaxed text-white/80" style={{ "--i": 2 } as React.CSSProperties}>{t(p.blurb)}</p>
              <dl className="rise mt-7 grid max-w-xl gap-x-10 gap-y-5 border-t border-gold/30 pt-6 text-sm sm:grid-cols-2" style={{ "--i": 3 } as React.CSSProperties}>
                {facts.map(([k, v]) => (
                  <div key={k}><dt className="text-xs uppercase tracking-[0.2em] text-gold">{k}</dt><dd className="mt-1 text-base text-white/90">{v}</dd></div>
                ))}
              </dl>
              <div className="rise mt-8 flex flex-wrap gap-3" style={{ "--i": 4 } as React.CSSProperties}>
                <Button href={href(locale, "/courses")} variant="gold" size="lg">{t("Enroll now")}</Button>
                <Button href={href(locale, "/programs")} variant="outline" size="lg" className="!border-white/30 !bg-transparent !text-white hover:!border-gold hover:!text-gold">{t("All course topics")}</Button>
              </div>
            </div>
            <div className="order-1 mx-auto w-full max-w-[27rem] lg:order-2">
              <ProgramThumb p={p} name={name} tag={t("Course")} eager className="rounded-[14px] shadow-[0_44px_80px_-34px_rgba(0,0,0,.85)]" />
            </div>
          </div>
        </div>
      </section>

      <section className="border-b border-line bg-surface">
        <div className="mx-auto max-w-6xl px-5 py-16">
          <SectionHead eyebrow={t("Topics")} title={rich(t("What you will *cover*"), "text-primary")}
            lead={t("Four areas most courses of this kind work through. The order and the depth are set by the academy teaching it.")} />
          <ol className="mt-10 grid gap-4 sm:grid-cols-2">
            {p.topics.map((x, i) => (
              <li key={x} className="m-row relative flex items-center gap-5 overflow-hidden rounded-[12px] border border-line bg-sheet p-5 sm:p-6" style={{ "--i": i } as React.CSSProperties}>
                <span aria-hidden="true" className="font-display w-12 shrink-0 text-6xl leading-none" style={{ color: cat.mid }}>{i + 1}</span>
                <span className="text-lg leading-snug text-ink">{t(x)}</span>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="khatam relative text-white">
        <div className="relative mx-auto max-w-6xl px-5 py-16">
          <p className="text-xs font-semibold uppercase tracking-[0.3em] text-gold">{t("How it works")}</p>
          <h2 className="mt-3 max-w-2xl text-4xl sm:text-5xl">{rich(t("From topic to *certificate*"), "gold-shimmer pe-2")}</h2>
          <ol className="mt-12 grid gap-px overflow-hidden rounded-[10px] border border-white/15 bg-white/15 md:grid-cols-3">
            {steps.map(([h, d], i) => (
              <li key={h} className="bg-primary-dark/90 p-7 backdrop-blur">
                <span aria-hidden="true" className="gold-shimmer font-display text-5xl leading-none">{i + 1}</span>
                <h3 className="font-display mt-4 text-2xl">{h}</h3>
                <p className="mt-2 leading-relaxed text-white/75">{d}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <div className="mx-auto max-w-4xl px-5 py-16">
        <SectionHead eyebrow={t("Questions")} title={t("Common questions")} />
        <div className="mt-8 divide-y divide-line border-y border-line">
          {faq.map((f) => (
            <details key={f.q} className="group py-5">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-6 text-lg font-semibold [&::-webkit-details-marker]:hidden">
                {f.q}<span aria-hidden="true" className="relative h-4 w-4 shrink-0 before:absolute before:inset-x-0 before:top-1/2 before:h-0.5 before:-translate-y-1/2 before:bg-gold-deep after:absolute after:inset-y-0 after:left-1/2 after:w-0.5 after:-translate-x-1/2 after:bg-gold-deep after:transition-transform group-open:after:scale-y-0" />
              </summary>
              <p className="mt-3 max-w-2xl leading-relaxed text-muted">{f.a}</p>
            </details>
          ))}
        </div>

        <div className="mt-14">
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-gold-deep">{t("More in {group}", { group: t(cat.name) })}</p>
          <ul className="mt-4 grid gap-x-8 sm:grid-cols-2">
            {more.map((x) => (
              <li key={x.slug} className="border-b border-line">
                <Link href={href(locale, `/programs/${x.slug}`)} className="group flex items-baseline gap-4 py-4">
                  <span aria-hidden="true" className="w-24 shrink-0"><span lang="ar" dir="rtl" className="arabic-title block w-fit text-3xl leading-none" style={{ color: cat.mid }}>{x.ar}</span></span>
                  <span className="font-display text-2xl underline-offset-4 group-hover:underline">{t(x.name)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <CtaBand eyebrow={name} title={rich(t("Find a teacher for *{name}.*", { name }), "gold-shimmer")}
        text={t("Open the course list to find an academy teaching this topic, then compare their schedules and terms.")}
        primary={{ label: t("Enroll now"), href: href(locale, "/courses") }} secondary={{ label: t("All course topics"), href: href(locale, "/programs") }} />
    </main>
  );
}
