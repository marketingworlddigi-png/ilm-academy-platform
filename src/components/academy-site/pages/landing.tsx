import Link from "next/link";
import { JsonLd } from "@/components/json-ld";
import { Button } from "@/components/ui";
import { AUDIENCES, type Audience } from "@/content/academy/audiences";
import { TRIAL_HREF } from "@/content/academy/brand";
import { COURSES, whoText } from "@/content/academy/courses";
import { LESSON_MINUTES, money, price } from "@/content/academy/fees";
import { PLACES, PLACES_FAQ, type Place } from "@/content/academy/places";
import { academyPageLd } from "@/lib/academy-schema";
import { AUDIENCE_TONE, COUNTRY, Callout, Card, CoursePhoto, FactStrip, FeatureCard, IconChip, Pill, Rail, TONE, TickList, TileLink, type Tone } from "../blocks";
import { EnrollLink, FaqList, Section, SectionHead, TrialBand, Top, Wrap } from "../bits";
import { FitList, PlaceIntro, PlaceStart, PlacesGlance, SameLessonTable } from "../places-parts";
import { ArrowIcon, ClockIcon, CoinIcon, GlobeIcon, InfoIcon, LockIcon, ShieldIcon, SmileIcon, SproutIcon, TargetIcon, UserIcon } from "../icons";

// Pages written for one kind of searcher: a parent of a child, an adult beginner, a sister, a new Muslim, and a family in a particular country.

const AUDIENCE_ICON = { kids: SmileIcon, adults: UserIcon, sisters: ShieldIcon, "new-muslims": SproutIcon } as const;

export function AudiencePage({ audience: a }: { audience: Audience }) {
  const courses = COURSES.filter((c) => c[a.flag]);
  const others = AUDIENCES.filter((x) => x.id !== a.id);
  const tone: Tone = AUDIENCE_TONE[a.id] ?? "teal";
  return (
    <>
      <Top crumbs={[{ label: a.name, path: `/for/${a.slug}` }]} eyebrow={`For ${a.name.toLowerCase()}`} title={a.title} answer={a.answer}>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <Button href={TRIAL_HREF} variant="gold" size="lg">Book a free trial class</Button>
          <EnrollLink />
        </div>
      </Top>

      <Section>
        <div className="grid gap-10 lg:grid-cols-[0.8fr_1.2fr] lg:gap-14">
          <div className="lg:sticky lg:top-28 lg:self-start">
            <SectionHead eyebrow="Why it works" title={a.heading} />
          </div>
          <ul className="grid gap-5 sm:grid-cols-2">
            {a.why.map((w, i) => (
              <li key={w.h}>
                <Card tone={tone} className="h-full">
                  <IconChip tone={tone}><span className="font-display text-xl">{i + 1}</span></IconChip>
                  <h3 className="mt-4 font-display text-xl leading-snug text-primary-dark sm:text-2xl">{w.h}</h3>
                  <p className="mt-2 leading-relaxed text-ink">{w.p}</p>
                </Card>
              </li>
            ))}
          </ul>
        </div>
      </Section>

      <Section className="acad-warm">
        <div className="grid gap-8 lg:grid-cols-[1.1fr_0.9fr] lg:gap-12">
          <div className="space-y-6">
            <FeatureCard icon={<TargetIcon className="h-6 w-6" />} tone={tone} title="Where to start">
              <p className="text-lg">{a.start}</p>
            </FeatureCard>
            <FeatureCard icon={<UserIcon className="h-6 w-6" />} tone="gold" title="Your teacher">
              <p className="text-lg">{a.teacher}</p>
            </FeatureCard>
            {a.parents.length > 0 && (
              <FeatureCard icon={<ShieldIcon className="h-6 w-6" />} tone="rose" title="For parents">
                <TickList className="mt-1" items={a.parents} />
              </FeatureCard>
            )}
          </div>
          <div className="lg:sticky lg:top-28 lg:self-start">
            <div className="khatam relative overflow-hidden rounded-3xl p-5 text-white shadow-[0_34px_60px_-34px_rgba(8,50,63,.8)] sm:p-7">
              <h2 className="text-2xl leading-tight text-white sm:text-3xl">Courses people in this group take</h2>
              <ul className="mt-5 space-y-2.5">
                {courses.map((c) => (
                  <li key={c.slug}>
                    <Link href={`/courses/${c.slug}`} className="group flex items-center gap-3.5 rounded-xl bg-white/[0.07] p-2.5 ring-1 ring-white/10 transition-colors duration-200 hover:bg-white/15">
                      <CoursePhoto slug={c.slug} className="h-14 w-14 shrink-0 rounded-lg" />
                      <span className="min-w-0 flex-1">
                        <span className="block font-semibold leading-snug text-white group-hover:text-gold">{c.name}</span>
                        <span className="block text-sm text-white/65">{whoText(c.who)}</span>
                      </span>
                      <ArrowIcon className="h-4 w-4 shrink-0 text-gold transition-transform duration-200 group-hover:translate-x-1" />
                    </Link>
                  </li>
                ))}
              </ul>
              <p className="mt-5 text-sm text-white/70">Lessons are {LESSON_MINUTES} minutes. <Link className="text-gold underline underline-offset-4" href="/fees">See the fees</Link>.</p>
            </div>
          </div>
        </div>
      </Section>

      <Section className="acad-cool">
        <div className="grid gap-10 lg:grid-cols-[0.7fr_1.3fr] lg:gap-16">
          <div className="lg:sticky lg:top-28 lg:self-start">
            <SectionHead eyebrow="Questions" title={`Asked by ${a.name === "Kids" ? "parents" : a.name.toLowerCase()}`} />
          </div>
          <FaqList items={a.faq} variant="cards" />
        </div>
      </Section>

      <Section className="!py-12 sm:!py-16">
        <SectionHead eyebrow="Also for" title="Other families we teach" />
        <ul className="mt-8 grid gap-4 sm:grid-cols-3 lg:gap-5">
          {others.map((o) => {
            const Icon = AUDIENCE_ICON[o.id as keyof typeof AUDIENCE_ICON] ?? SmileIcon;
            return (
              <li key={o.id}>
                <TileLink href={`/for/${o.slug}`} tone={AUDIENCE_TONE[o.id] ?? "teal"} icon={<Icon className="h-6 w-6" />} title={o.title} />
              </li>
            );
          })}
        </ul>
      </Section>
      <TrialBand />
      <JsonLd data={academyPageLd({ path: `/for/${a.slug}`, name: a.title, description: a.description })} />
    </>
  );
}

export const PLACES_META = {
  title: "Online Quran Classes: USA, UK, Canada, Australia and Europe",
  description: "Live online Quran and Islamic studies lessons for families in the USA, the UK, Canada, Australia and Europe, in your time zone and your currency. Free trial class.",
};

export function PlacesIndex() {
  return (
    <>
      <Top
        crumbs={[{ label: "Where we teach", path: "/online-quran-classes" }]}
        eyebrow="Where we teach"
        title="Online Quran classes in the USA, UK, Canada, Australia and Europe"
        answer="Lessons are live on video, so you can book from any of the countries on this page. Times are shown in your time zone and fees in your own currency."
      />

      <section className="relative z-10 -mt-8 sm:-mt-10">
        <Wrap className="pb-10 sm:pb-14">
          <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-6 lg:gap-6">
            {PLACES.map((p, i) => {
              const k = COUNTRY[p.slug] ?? COUNTRY.usa;
              // Five countries: three across the top row (two of six columns each) and two below (three each). On a tablet they sit two across, and the fifth runs the full width.
              return (
                <li key={p.slug} className={`${i < 3 ? "lg:col-span-2" : "lg:col-span-3"} ${i === PLACES.length - 1 && PLACES.length % 2 === 1 ? "sm:col-span-2" : ""}`}>
                  <article className="group relative flex h-full flex-col overflow-hidden rounded-3xl bg-white p-6 pt-8 ring-1 ring-line shadow-[0_28px_52px_-30px_rgba(8,50,63,.6)] transition duration-300 hover:-translate-y-1 sm:p-8 sm:pt-10">
                    <span aria-hidden="true" className={`absolute inset-x-0 top-0 h-2 bg-gradient-to-r ${TONE[k.tone].bar}`} />
                    <span aria-hidden="true" className={`font-display text-7xl font-semibold leading-none text-transparent bg-gradient-to-br bg-clip-text sm:text-8xl ${k.ink}`}>{k.code}</span>
                    <h2 className="mt-3 font-display text-3xl text-primary-dark">
                      <Link href={`/online-quran-classes/${p.slug}`} className="outline-offset-4 after:absolute after:inset-0 after:content-['']">{p.name}</Link>
                    </h2>
                    <p className="mt-3 flex-1 leading-relaxed text-ink">{p.answer}</p>
                    <div className="mt-5 flex flex-wrap gap-2">
                      {p.zones.map((z) => <Pill key={z.abbr} tone={k.tone}>{z.abbr}</Pill>)}
                      <Pill tone="gold">{p.currencyName}</Pill>
                    </div>
                    <span aria-hidden="true" className="mt-5 flex items-center gap-2 font-semibold text-primary group-hover:text-primary-dark">
                      {p.title} <ArrowIcon className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-1" />
                    </span>
                  </article>
                </li>
              );
            })}
          </ul>
        </Wrap>
      </section>

      <Section className="!pt-4 sm:!pt-6">
        <SectionHead eyebrow="At a glance" title="The five countries side by side" lead="Where the clocks change, which currency the fees are shown in and which privacy law applies. Open a country for its time zones, its school year and its questions." />
        <div className="mt-8"><PlacesGlance /></div>
      </Section>

      <Section className="acad-warm !py-12 sm:!py-16">
        <SectionHead eyebrow="The same in every country" title="What stays the same wherever you live" />
        <ul className="mt-8 grid gap-5 sm:grid-cols-3">
          <li><FeatureCard icon={<GlobeIcon className="h-6 w-6" />} tone="teal" title="Live on video">Every lesson is live with a teacher, so you can book from any of the countries on this page.</FeatureCard></li>
          <li><FeatureCard icon={<ClockIcon className="h-6 w-6" />} tone="gold" title="Times in your time zone">Times are shown in your own time zone, and the teacher works around school hours and work.</FeatureCard></li>
          <li><FeatureCard icon={<CoinIcon className="h-6 w-6" />} tone="rose" title="Fees in your currency">Fees are shown in dollars, pounds, Canadian dollars, euros or Australian dollars, so you see the real figure before you book.</FeatureCard></li>
        </ul>
      </Section>

      <Section>
        <div className="grid gap-10 lg:grid-cols-[0.7fr_1.3fr] lg:gap-16">
          <div className="lg:sticky lg:top-28 lg:self-start">
            <SectionHead eyebrow="Before you book" title="Questions from families in any country" />
          </div>
          <FaqList items={PLACES_FAQ} variant="cards" />
        </div>
      </Section>
      <TrialBand />
      <JsonLd data={academyPageLd({ path: "/online-quran-classes", type: "CollectionPage", name: "Online Quran classes in the USA, UK, Canada, Australia and Europe", description: PLACES_META.description })} />
    </>
  );
}

export function PlacePage({ place: p }: { place: Place }) {
  const one = money(price("one", "core", 2, p.currency), p.currency);
  const group = money(price("group", "core", 2, p.currency), p.currency);
  const others = PLACES.filter((x) => x.slug !== p.slug);
  const k = COUNTRY[p.slug] ?? COUNTRY.usa;
  return (
    <>
      <Top
        crumbs={[{ label: "Where we teach", path: "/online-quran-classes" }, { label: p.short === "Canada" ? "Canada" : p.short.replace("the ", ""), path: `/online-quran-classes/${p.slug}` }]}
        eyebrow={`Lessons for ${p.short}`}
        title={p.title}
        answer={p.answer}
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <Button href={TRIAL_HREF} variant="gold" size="lg">Book a free trial class</Button>
          <EnrollLink />
        </div>
      </Top>

      <FactStrip
        facts={[
          { icon: <GlobeIcon className="h-5 w-5" />, tone: "teal", label: "Time zones", value: p.zones.map((z) => z.abbr).join(", ") },
          { icon: <CoinIcon className="h-5 w-5" />, tone: "gold", label: "Fees in", value: p.currencyName },
          { icon: <ClockIcon className="h-5 w-5" />, tone: "plum", label: "Lesson", value: `${LESSON_MINUTES} minutes` },
          { icon: <LockIcon className="h-5 w-5" />, tone: "rose", label: "Privacy", value: p.law.name },
        ]}
      />

      <PlaceIntro place={p} />

      <Section className="!pt-8 sm:!pt-10">
        <SectionHead eyebrow="Your clock" title="Time zones" />
        <ul className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {p.zones.map((z) => (
            <li key={z.name}>
              <Card tone={k.tone} className="h-full">
                <div className="flex items-center gap-3.5">
                  <IconChip tone={k.tone} size="sm"><ClockIcon className="h-5 w-5" /></IconChip>
                  <div>
                    <p className="font-display text-xl text-primary-dark">{z.name} ({z.abbr})</p>
                    <p className="text-sm text-muted">{z.offset}</p>
                  </div>
                </div>
                <p className="mt-3 leading-relaxed text-ink">{z.example}</p>
              </Card>
            </li>
          ))}
        </ul>
        <Callout className="mt-6" icon={<InfoIcon className="h-5 w-5" />} tone="gold">{p.clocks}</Callout>
        <SameLessonTable place={p} />
      </Section>

      <Section className="acad-warm">
        <div className="grid gap-10 lg:grid-cols-[0.75fr_1.25fr] lg:gap-14">
          <div className="lg:sticky lg:top-28 lg:self-start">
            <SectionHead eyebrow="Booking" title="When families here book" />
          </div>
          <ul className="grid gap-5 sm:grid-cols-2">
            {p.windows.map((w, i) => (
              <li key={w.h}>
                <Card tone={(["teal", "gold", "rose", "plum"] as const)[i % 4]} className="h-full">
                  <h3 className="font-display text-xl text-primary-dark sm:text-2xl">{w.h}</h3>
                  <p className="mt-2 leading-relaxed text-ink">{w.p}</p>
                </Card>
              </li>
            ))}
          </ul>
        </div>
      </Section>

      <Section>
        <div className="grid gap-10 lg:grid-cols-[0.75fr_1.25fr] lg:gap-14">
          <div className="lg:sticky lg:top-28 lg:self-start">
            <SectionHead eyebrow="Day to day" title="How lessons fit in here" lead="What is worth planning around in this country." />
          </div>
          <FitList place={p} />
        </div>
      </Section>

      <Section className="acad-cool">
        <div className="grid gap-10 lg:grid-cols-[0.75fr_1.25fr] lg:gap-14">
          <div className="lg:sticky lg:top-28 lg:self-start">
            <SectionHead eyebrow="Through the year" title="The year here" />
          </div>
          <Rail steps={p.calendar.map((c) => ({ h: c.h, p: c.p }))} />
        </div>
      </Section>

      <Section>
        <SectionHead eyebrow="Fees" title={`Fees in ${p.currencyName}`} lead={`Two ${LESSON_MINUTES}-minute lessons a week. Three, four and five lessons a week cost more.`} />
        <div className="mt-8 grid gap-5 lg:grid-cols-2 lg:gap-6">
          <div className="khatam relative overflow-hidden rounded-3xl p-6 text-white shadow-[0_34px_60px_-34px_rgba(8,50,63,.8)] sm:p-8">
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-gold">One-to-one</p>
            <p className="mt-3 flex items-baseline gap-2"><span className="gold-shimmer font-display text-5xl leading-none sm:text-6xl">{one}</span><span className="text-white/70">a month</span></p>
            <p className="mt-3 leading-relaxed text-white/80">Your own teacher, for the student alone. Best for Hifz, adults and anyone who wants the pace set just for them.</p>
          </div>
          <Card tone="gold" className="p-6 sm:p-8">
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-gold-deep">Small group of four</p>
            <p className="mt-3 flex items-baseline gap-2"><span className="font-display text-5xl leading-none text-primary-dark sm:text-6xl">{group}</span><span className="text-muted">a month</span></p>
            <p className="mt-3 leading-relaxed text-ink">A group of up to four students at a similar level. It suits siblings and friends who learn at a similar pace.</p>
          </Card>
        </div>
        <p className="mt-6 text-muted">The <Link className="font-semibold text-primary underline underline-offset-4" href="/fees">fees page</Link> lists every plan.</p>
        <Callout className="mt-6" icon={<LockIcon className="h-5 w-5" />} tone="rose" title={`Your privacy: ${p.law.name}`}>{p.law.line}</Callout>
      </Section>

      <PlaceStart place={p} />

      <Section className="acad-cool">
        <div className="grid gap-10 lg:grid-cols-[0.7fr_1.3fr] lg:gap-16">
          <div className="lg:sticky lg:top-28 lg:self-start">
            <SectionHead eyebrow="Questions" title={`For families in ${p.short}`} />
          </div>
          <FaqList items={p.faq} variant="cards" />
        </div>
      </Section>

      <Section className="!py-12 sm:!py-16">
        <SectionHead eyebrow="Also" title="Lessons in the other countries" />
        <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:gap-5">
          {others.map((o) => {
            const ok = COUNTRY[o.slug] ?? COUNTRY.usa;
            return (
              <li key={o.slug}>
                <TileLink href={`/online-quran-classes/${o.slug}`} tone={ok.tone} icon={<span className="font-display text-lg">{ok.code}</span>} title={o.title} note={`Fees in ${o.currencyName}.`} />
              </li>
            );
          })}
        </ul>
      </Section>
      <TrialBand />
      <JsonLd data={academyPageLd({ path: `/online-quran-classes/${p.slug}`, name: p.title, description: p.description })} />
    </>
  );
}
