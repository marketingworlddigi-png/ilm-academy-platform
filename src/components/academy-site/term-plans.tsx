import Link from "next/link";
import { TRIAL_HREF } from "@/content/academy/brand";
import { TERMS, TERM_PLAN, money, price, termMonthly, termSaving, termTotal } from "@/content/academy/fees";
import { IconChip } from "./blocks";
import { EnrollLink, Section, SectionHead } from "./bits";
import { ArrowIcon, CalendarIcon, CheckIcon, CoinIcon, TargetIcon } from "./icons";

// The six-month and yearly plans for children, on the fees page: the plans side by side with the real sums, then what a plan adds, then the next step.
// Every figure comes from the same functions as the fee table, so the page cannot disagree with it.

const GROUP_ICON = { target: TargetIcon, calendar: CalendarIcon, coin: CoinIcon } as const;
const GROUP_TONE = { target: "teal", calendar: "gold", coin: "rose" } as const;

export function TermPlansSection() {
  // One worked example, in US dollars, for a child on three one-to-one lessons a week.
  const eg = price("one", "core", 3, "USD");
  const best = TERMS.reduce((a, b) => (b.percentOff > a.percentOff ? b : a));

  return (
    <Section tone="dark" id="term-plans" className="scroll-mt-24 overflow-hidden">
      <div className="grid items-start gap-12 lg:grid-cols-[0.8fr_1.2fr] lg:gap-14">
        <div>
          <SectionHead light eyebrow={TERM_PLAN.eyebrow} title={TERM_PLAN.title} lead={TERM_PLAN.lead} />
          <dl className="mt-9 grid grid-cols-2 gap-3 sm:gap-4">
            {TERMS.map((t) => (
              <div key={t.id} className="rounded-2xl bg-white/[0.07] p-4 ring-1 ring-white/15 sm:p-5">
                <dt className="text-sm font-medium text-white/70">{t.months} months at once</dt>
                <dd className="mt-1 font-display text-5xl leading-none text-gold sm:text-6xl">
                  {t.percentOff}<span className="text-3xl sm:text-4xl">%</span>
                  <span className="ms-1.5 font-sans text-base font-semibold text-white/80">off</span>
                </dd>
              </div>
            ))}
          </dl>
          <p className="mt-6 leading-relaxed text-white/80">{TERM_PLAN.open}</p>
        </div>

        <div>
          <p className="max-w-xl text-sm leading-relaxed text-white/75">
            Worked example: three one-to-one lessons a week, at {money(eg, "USD")} a month on the monthly plan. The same sums work for any plan in the fee table.
          </p>
          <div className="mt-4 grid gap-4 sm:grid-cols-3 sm:items-stretch">
            <div className="flex flex-col rounded-2xl bg-white/[0.07] p-5 ring-1 ring-white/15">
              <p className="text-sm font-semibold uppercase tracking-[0.14em] text-white/70">Monthly</p>
              <p className="mt-3 font-display text-[2.6rem] leading-none text-white">{money(eg, "USD")}</p>
              <p className="mt-1 text-sm text-white/70">a month</p>
              <Bar pct={100} />
              <p className="mt-auto pt-5 text-sm leading-snug text-white/75">Pay month by month. This is the price the others are measured against.</p>
            </div>

            {TERMS.map((t) => {
              const featured = t.id === best.id;
              const pct = Math.round((termMonthly(eg, t) / eg) * 100);
              return (
                <div
                  key={t.id}
                  className={`relative flex flex-col rounded-2xl p-5 ${featured
                    ? "bg-gradient-to-br from-gold to-[#e8951a] text-ink shadow-[0_28px_60px_-24px_rgba(245,166,35,.65)] ring-1 ring-white/40 sm:-my-3 sm:pb-8 sm:pt-8"
                    : "bg-white/[0.12] text-white ring-1 ring-gold/40"}`}
                >
                  {featured && (
                    <span className="absolute -top-3 start-5 rounded-full bg-primary-dark px-3 py-1 text-xs font-semibold uppercase tracking-[0.14em] text-gold shadow-md ring-1 ring-gold/50">
                      Best value
                    </span>
                  )}
                  <p className={`text-sm font-semibold uppercase tracking-[0.14em] ${featured ? "text-ink/75" : "text-white/70"}`}>{t.months} months</p>
                  <p className={`mt-3 font-display text-[2.6rem] leading-none ${featured ? "text-ink" : "text-white"}`}>{money(termMonthly(eg, t), "USD")}</p>
                  <p className={`mt-1 text-sm ${featured ? "text-ink/75" : "text-white/70"}`}>about a month</p>
                  <Bar pct={pct} featured={featured} />
                  <dl className="mt-5 space-y-2 text-sm">
                    <div className="flex items-baseline justify-between gap-3">
                      <dt className={featured ? "text-ink/75" : "text-white/70"}>Paid once</dt>
                      <dd className="font-semibold">{money(termTotal(eg, t), "USD")}</dd>
                    </div>
                    <div className="flex items-baseline justify-between gap-3">
                      <dt className={featured ? "text-ink/75" : "text-white/70"}>You keep</dt>
                      <dd className={`rounded-full px-2.5 py-0.5 font-semibold ${featured ? "bg-primary-dark text-gold" : "bg-gold text-ink"}`}>{money(termSaving(eg, t), "USD")}</dd>
                    </div>
                  </dl>
                  <p className={`mt-auto pt-5 text-sm leading-snug ${featured ? "text-ink/80" : "text-white/75"}`}>
                    {t.percentOff}% off. Up to {t.pauseWeeks} weeks on hold for Eid, travel or exams.
                  </p>
                </div>
              );
            })}
          </div>
          <p className="mt-4 text-xs leading-snug text-white/60">The bars compare what one month costs on each plan with the monthly plan.</p>
        </div>
      </div>

      <div className="mt-14 overflow-hidden rounded-3xl bg-white/[0.06] ring-1 ring-white/15 sm:mt-16">
        <div className="border-b border-white/10 px-6 py-5 sm:px-9 sm:py-6">
          <h3 className="font-display text-2xl text-white sm:text-3xl">What a term plan adds</h3>
        </div>
        <div className="grid divide-y divide-white/10 lg:grid-cols-3 lg:divide-x lg:divide-y-0 rtl:lg:divide-x-reverse">
          {TERM_PLAN.groups.map((g) => {
            const Icon = GROUP_ICON[g.icon];
            return (
              <div key={g.h} className="p-6 sm:p-9">
                <div className="flex items-center gap-3.5">
                  <IconChip tone={GROUP_TONE[g.icon]}><Icon className="h-6 w-6" /></IconChip>
                  <h4 className="font-display text-xl leading-tight text-white sm:text-2xl">{g.h}</h4>
                </div>
                <ul className="mt-6 space-y-4">
                  {g.lines.map((l) => (
                    <li key={l} className="flex gap-3 text-[0.97rem] leading-relaxed text-white/85">
                      <span aria-hidden="true" className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full bg-gold text-ink"><CheckIcon className="h-3.5 w-3.5" /></span>
                      <span>{l}</span>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
        <div className="flex flex-col gap-5 border-t border-white/10 bg-white/[0.04] px-6 py-6 sm:px-9 sm:py-7 lg:flex-row lg:items-center lg:justify-between lg:gap-10">
          <p className="max-w-2xl leading-relaxed text-white/80">{TERM_PLAN.start}</p>
          <div className="flex shrink-0 flex-col gap-3 sm:flex-row sm:items-center">
            <Link href={TRIAL_HREF} className="inline-flex items-center justify-center gap-2 rounded-[10px] bg-gold px-6 py-3 text-base font-semibold text-ink shadow-sm transition-colors hover:bg-white">
              Book the free trial first <ArrowIcon className="h-4 w-4" />
            </Link>
            <EnrollLink tone="dark" />
          </div>
        </div>
      </div>
    </Section>
  );
}

/** A thin bar: how much one month costs on a plan, as a share of the monthly price. Decoration; the figures beside it carry the meaning. */
function Bar({ pct, featured = false }: { pct: number; featured?: boolean }) {
  return (
    <span aria-hidden="true" className={`mt-4 block h-1.5 overflow-hidden rounded-full ${featured ? "bg-ink/15" : "bg-white/15"}`}>
      <span className={`block h-full rounded-full ${featured ? "bg-primary-dark" : "bg-gold"}`} style={{ width: `${pct}%` }} />
    </span>
  );
}
