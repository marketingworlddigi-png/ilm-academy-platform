import Link from "next/link";
import { JsonLd } from "@/components/json-ld";
import { REFER_HREF, REFER_META, referContent } from "@/content/academy/refer";
import { academyPageLd } from "@/lib/academy-schema";
import { Callout, FeatureCard, Rail, TickList } from "../blocks";
import { FaqList, Section, SectionHead, TrialBand, Top } from "../bits";
import { ArrowIcon, ChatIcon, CoinIcon, PeopleIcon } from "../icons";

// The public Refer a family page. It exists only while the owner has the referral program switched on (the route returns "not found"
// otherwise), and the percentage on it is the owner's own setting, passed in by the route.

export function ReferPage({ percent }: { percent: number }) {
  const c = referContent(percent);
  return (
    <>
      <Top crumbs={[{ label: "Refer a family", path: REFER_HREF }]} eyebrow="Refer a family" title="Know a family who would like Quran lessons?" answer={c.answer} />

      <Section>
        <div className="grid gap-10 lg:grid-cols-[0.85fr_1.15fr] lg:gap-14">
          <div className="space-y-6 lg:sticky lg:top-28 lg:self-start">
            <SectionHead eyebrow={c.gets.eyebrow} title={c.gets.title} lead={c.gets.lead} />
            <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-gold to-[#e8951a] p-7 text-ink shadow-[0_30px_54px_-30px_rgba(154,90,0,.8)] sm:p-9">
              <p className="font-display text-7xl leading-none sm:text-8xl" aria-label={`${percent} percent`}>{c.gets.big}</p>
              <p className="mt-3 text-lg font-semibold leading-snug">{c.gets.bigNote}</p>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
              <FeatureCard icon={<PeopleIcon className="h-6 w-6" />} tone="teal" title="For you">{c.gets.you}</FeatureCard>
              <FeatureCard icon={<CoinIcon className="h-6 w-6" />} tone="plum" title="For the family you told">{c.gets.them}</FeatureCard>
            </div>
          </div>
          <div>
            <h2 className="text-3xl leading-tight text-primary-dark sm:text-4xl">Three steps</h2>
            <div className="mt-6">
              <Rail steps={c.steps} />
            </div>
            <p className="mt-8">
              <Link href="/learn/referrals" className="inline-flex items-center gap-2 rounded-[10px] bg-primary-dark px-6 py-3 text-base font-semibold text-white shadow-md transition-colors hover:bg-ink">
                {c.studentCta} <ArrowIcon className="h-4 w-4" />
              </Link>
            </p>
            <p className="mt-3 text-sm text-muted">{c.studentNote}</p>
          </div>
        </div>
      </Section>

      <Section className="acad-warm">
        <div className="grid items-start gap-10 lg:grid-cols-[1.15fr_0.85fr] lg:gap-14">
          <div>
            <SectionHead eyebrow="The rules" title={c.rulesTitle} lead={c.rulesLead} />
            <TickList className="mt-7" items={c.rules} />
          </div>
          <div className="lg:mt-24">
            <Callout icon={<ChatIcon className="h-5 w-5" />} tone="rose" title={c.careTitle}>
              <p>{c.care}</p>
            </Callout>
          </div>
        </div>
      </Section>

      <Section className="acad-cool">
        <SectionHead eyebrow="Questions" title={c.faqTitle} />
        <FaqList className="mt-8" items={c.faq} variant="cards" />
      </Section>

      <TrialBand />
      <JsonLd data={academyPageLd({ path: REFER_HREF, name: "Refer a family", description: REFER_META.description })} />
    </>
  );
}
