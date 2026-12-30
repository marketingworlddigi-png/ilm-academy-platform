import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { Button } from "@/components/ui";
import { TRIAL_HREF } from "@/content/academy/brand";
import { TERMS, TERM_PLAN, money, price, termMonthly, termSaving, termTotal } from "@/content/academy/fees";
import { IconChip } from "./blocks";
import { Section, SectionHead } from "./bits";
import { ArrowIcon, CalendarIcon, ShieldIcon, SwapIcon, UserIcon } from "./icons";

// The six-month and yearly plans on the home page, drawn as one year of lessons. Three lanes sit on the same twelve-month ruler:
// twelve separate payments, one payment for six months, one payment for the year. Every figure comes from the same functions as the
// fee table and the fees page, so the three cannot disagree. The bars are decoration (aria-hidden); the prices beside them say it all.

const MONTHS = Array.from({ length: 12 }, (_, i) => i + 1);
const at = (i: number) => ({ "--i": i }) as CSSProperties;

export function HomeTermPlans() {
  const [six, year] = TERMS;
  // One worked example, in US dollars, for a child on three one-to-one lessons a week: the same example the fees page uses.
  const eg = price("one", "core", 3, "USD");
  // Months of lessons the yearly discount is worth, so the striped end of the bar is as long as the saving really is.
  const kept = Math.round(termSaving(eg, year) / eg);

  const facts: { tone: "teal" | "gold" | "rose"; Icon: typeof UserIcon; h: string; p: string }[] = [
    { tone: "teal", Icon: UserIcon, h: "The same teacher", p: "For the whole term, as long as your lesson times stay the same." },
    { tone: "gold", Icon: CalendarIcon, h: "Room for Eid and travel", p: `Up to ${six.pauseWeeks} weeks on hold on a six-month plan and ${year.pauseWeeks} on a yearly plan.` },
    { tone: "rose", Icon: SwapIcon, h: "You choose what comes next", p: "Nothing renews on its own. We write to you a month before the term ends." },
    { tone: "teal", Icon: ShieldIcon, h: "Refunded at the term price", p: "Stop part-way and the lessons you did not take come back at the price you paid, not the monthly one." },
  ];

  return (
    <Section tone="dark" id="term-plans" className="scroll-mt-24 overflow-hidden">
      <SectionHead
        light
        align="center"
        eyebrow={TERM_PLAN.eyebrow}
        title="Pay for the term and every month costs less"
        lead="A child who reads every week gets further than one who stops and starts. Choose six months or a year, pay once, and the monthly price comes down."
      />

      <div className="mx-auto mt-10 max-w-5xl rounded-3xl bg-white/[0.06] p-4 ring-1 ring-white/15 sm:mt-12 sm:p-8 lg:p-10">
        <p className="max-w-2xl text-sm leading-relaxed text-white/75">
          One year of lessons, month by month. Worked example: three one-to-one lessons a week, at {money(eg, "USD")} a month on the monthly plan. The same sums work for any plan in the fee table.
        </p>

        {/* The ruler. The twelve cells line up with the bars in every lane below. */}
        <div className="mt-6 lg:grid lg:grid-cols-[13rem_1fr] lg:gap-8">
          <p className="hidden text-xs font-semibold uppercase tracking-[0.16em] text-white/55 lg:block">Month</p>
          <ol aria-hidden="true" className="grid grid-cols-12 gap-1 text-center text-[11px] font-semibold text-white/55 sm:text-xs">
            {MONTHS.map((m) => <li key={m}>{m}</li>)}
          </ol>
        </div>

        <div className="mt-2 divide-y divide-white/10 border-t border-white/10">
          <Lane
            name="Monthly"
            amount={money(eg, "USD")}
            unit="a month"
            note="Pay as you go, with no contract. This is the price the other two are measured against."
          >
            <div className="grid grid-cols-12 gap-1">
              {MONTHS.map((m) => (
                <span key={m} className="m-row grid h-12 place-items-center rounded-md bg-white/[0.09] text-xs font-semibold text-white/60 ring-1 ring-white/15" style={at(m - 1)}>$</span>
              ))}
            </div>
          </Lane>

          <Lane
            name={`${six.months} months`}
            chips={[`${six.percentOff}% off`]}
            amount={money(termMonthly(eg, six), "USD")}
            unit="about a month"
            note={`You keep ${money(termSaving(eg, six), "USD")} on the term.`}
          >
            <div className="grid grid-cols-12 gap-1">
              <span className="m-bar col-span-6 flex h-14 flex-col justify-center rounded-lg bg-gradient-to-r from-[#1c8f9c] to-[#2bb3bf] px-3 text-white shadow-[0_14px_30px_-18px_rgba(43,179,191,.9)] sm:h-12 sm:flex-row sm:items-center sm:justify-between" style={at(1)}>
                <span className="text-xs font-semibold leading-tight sm:text-sm">Paid once</span>
                <span className="font-display text-xl leading-none">{money(termTotal(eg, six), "USD")}</span>
              </span>
              <span className="m-bar col-span-6 flex h-14 items-center justify-center rounded-lg border border-dashed border-white/35 px-2 text-center text-xs leading-tight text-white/75 sm:h-12 sm:text-sm" style={at(2)}>
                Your choice, nothing renews
              </span>
            </div>
          </Lane>

          <Lane
            name={`${year.months} months`}
            chips={[`${year.percentOff}% off`]}
            featured
            amount={money(termMonthly(eg, year), "USD")}
            unit="about a month"
            note={<><span className="font-semibold text-gold">Best value.</span> You keep {money(termSaving(eg, year), "USD")}, about {kept} months of lessons.</>}
          >
            <div className="m-bar relative flex h-14 items-center gap-3 overflow-hidden rounded-lg bg-gradient-to-r from-gold to-[#e8951a] ps-3.5 text-ink shadow-[0_22px_44px_-20px_rgba(245,166,35,.85)] ring-1 ring-white/40 sm:h-12" style={at(2)}>
              <span className="relative z-10 text-xs font-semibold leading-tight sm:text-sm">Paid once</span>
              <span className="relative z-10 font-display text-xl leading-none">{money(termTotal(eg, year), "USD")}</span>
              <span
                className="absolute inset-y-0 end-0"
                style={{
                  width: `${(kept / 12) * 100}%`,
                  backgroundImage: "repeating-linear-gradient(135deg, rgba(8,47,59,.5) 0 6px, rgba(8,47,59,.16) 6px 12px)",
                }}
              />
            </div>
          </Lane>
        </div>

        <p className="mt-5 flex items-start gap-2.5 text-xs leading-relaxed text-white/65 sm:text-sm">
          <span aria-hidden="true" className="mt-0.5 h-3.5 w-6 shrink-0 rounded-sm ring-1 ring-white/30" style={{ backgroundImage: "repeating-linear-gradient(135deg, rgba(245,166,35,.9) 0 3px, rgba(245,166,35,.25) 3px 6px)" }} />
          <span>The striped end of the yearly bar is about {kept} months of lessons that the yearly plan takes off.</span>
        </p>
      </div>

      <ul className="mx-auto mt-12 grid max-w-5xl gap-x-8 gap-y-7 sm:grid-cols-2 lg:grid-cols-4">
        {facts.map(({ tone, Icon, h, p }) => (
          <li key={h} className="flex gap-3.5">
            <IconChip tone={tone}><Icon className="h-6 w-6" /></IconChip>
            <div className="min-w-0">
              <p className="font-display text-lg leading-snug text-white">{h}</p>
              <p className="mt-1 text-sm leading-relaxed text-white/75">{p}</p>
            </div>
          </li>
        ))}
      </ul>

      <div className="mx-auto mt-12 max-w-2xl text-center">
        <p className="leading-relaxed text-white/80">{TERM_PLAN.start}</p>
        <p className="mt-2 text-sm leading-relaxed text-white/65">{TERM_PLAN.open}</p>
        <div className="mt-7 flex flex-col items-center justify-center gap-4 sm:flex-row sm:gap-7">
          <Button href={TRIAL_HREF} variant="gold" size="lg">Book the free trial first</Button>
          <Link href="/fees#term-plans" className="inline-flex items-center gap-2 font-semibold text-gold underline underline-offset-4 hover:text-white">
            Every plan and the full terms <ArrowIcon className="h-4 w-4" />
          </Link>
        </div>
      </div>
    </Section>
  );
}

/** One row of the ruler: the plan and its price on the left (above the bar on a phone), the plan drawn across the twelve months on the right. */
function Lane({ name, chips = [], featured = false, amount, unit, note, children }: {
  name: string; chips?: string[]; featured?: boolean; amount: string; unit: string; note: ReactNode; children: ReactNode;
}) {
  return (
    <div className="py-6 lg:grid lg:grid-cols-[13rem_1fr] lg:items-center lg:gap-8">
      <div className="mb-4 lg:mb-0">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-white/75">{name}</p>
          {chips.map((c, i) => (
            <span key={c} className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-[0.1em] ${featured && i === chips.length - 1 ? "bg-gold text-ink" : "bg-white/15 text-white"}`}>{c}</span>
          ))}
        </div>
        <p className="mt-2 flex items-baseline gap-2">
          <span className={`font-display text-[2.6rem] leading-none ${featured ? "text-gold" : "text-white"}`}>{amount}</span>
          <span className="text-sm text-white/70">{unit}</span>
        </p>
        <p className="mt-2 text-sm leading-snug text-white/75">{note}</p>
      </div>
      <div aria-hidden="true">{children}</div>
    </div>
  );
}
