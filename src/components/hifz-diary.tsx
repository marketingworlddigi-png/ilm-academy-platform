import type { Locale } from "@/lib/i18n/config";
import { fmtDate, type Tr } from "@/lib/i18n/t";
import { Badge, Card } from "@/components/ui";
import { HIFZ_KINDS, KIND_HELP_MSG, KIND_MSG, QUALITY_BADGE, QUALITY_MSG, groupByDay, summarize, type HifzEntry } from "@/modules/academy-platform/hifz-labels";

// A student's Hifz diary, read only. The student's own page and the parent's page show exactly the same thing: what the teacher wrote,
// newest day first, with the three kinds of recitation explained once so nobody has to guess what "sabqi" or "manzil" means.

const TZ = "Asia/Karachi";

export function HifzDiary({ entries, t, locale, today }: { entries: HifzEntry[]; t: Tr; locale: Locale; today: string }) {
  const days = groupByDay(entries);
  const sum = summarize(entries, today);
  const day = (iso: string) => fmtDate(locale, iso, "short", TZ);

  return (
    <div className="space-y-5">
      <dl className="grid grid-cols-3 gap-3 text-center">
        <div className="rounded-xl border border-line bg-white px-2 py-3 sm:px-4">
          <dd className="text-2xl font-bold tabular-nums">{sum.days}</dd>
          <dt className="mt-0.5 text-[0.8rem] leading-snug text-ink-soft">{t("Days with an entry in the last 30 days")}</dt>
        </div>
        <div className="rounded-xl border border-line bg-white px-2 py-3 sm:px-4">
          <dd className="text-2xl font-bold tabular-nums">{sum.sabaqLines}</dd>
          <dt className="mt-0.5 text-[0.8rem] leading-snug text-ink-soft">{t("New lines learnt in the last 30 days")}</dt>
        </div>
        <div className="rounded-xl border border-line bg-white px-2 py-3 sm:px-4">
          <dd className="text-base font-bold leading-8"><bdi>{sum.lastSabaq ? day(sum.lastSabaq) : t("None yet")}</bdi></dd>
          <dt className="mt-0.5 text-[0.8rem] leading-snug text-ink-soft">{t("Last new lesson")}</dt>
        </div>
      </dl>

      <Card className="overflow-hidden">
        <ul className="divide-y divide-line">
          {days.map((d) => (
            <li key={d.date} className="p-4 sm:p-5">
              <p className="font-semibold"><bdi>{day(d.date)}</bdi></p>
              <ul className="mt-2 space-y-3">
                {d.entries.map((e) => (
                  <li key={e.id}>
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                      <span className="text-[0.82rem] font-bold uppercase tracking-wider text-primary">{t(KIND_MSG[e.kind])}</span>
                      <Badge tone={QUALITY_BADGE[e.quality]}>{t(QUALITY_MSG[e.quality])}</Badge>
                    </div>
                    <p className="mt-0.5"><bdi>{e.portion}</bdi></p>
                    {(e.lines !== null || e.mistakes !== null) && (
                      <p className="text-sm text-ink-soft">
                        {e.lines !== null && t.n(e.lines, "{n} line", "{n} lines")}
                        {e.lines !== null && e.mistakes !== null && " · "}
                        {e.mistakes !== null && t.n(e.mistakes, "{n} mistake", "{n} mistakes")}
                      </p>
                    )}
                    {e.note && <p className="mt-0.5 text-sm italic text-ink-soft"><bdi>{e.note}</bdi></p>}
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      </Card>

      <section aria-labelledby="hz-legend" className="rounded-xl bg-paper-2 p-4 text-sm">
        <h3 id="hz-legend" className="font-semibold">{t("What the three parts mean")}</h3>
        <ul className="mt-1.5 space-y-1 text-ink-soft">
          {HIFZ_KINDS.map((k) => <li key={k}>{t(KIND_HELP_MSG[k])}</li>)}
        </ul>
      </section>
    </div>
  );
}
