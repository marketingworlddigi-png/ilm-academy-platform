import type { Locale } from "@/lib/i18n/config";
import { fmtDate, type Tr } from "@/lib/i18n/t";
import { CONDUCT_MSG, GRADE_BANDS, figure, type ReportCard } from "@/modules/academy-platform/report-types";
import { ATTENDANCE_MSG } from "@/modules/academy-platform/student-labels";

// One student's report card for one term. The same sheet is shown on the student's page, on the staff preview and on the printable page,
// so the school hands out exactly what the student sees. Every word goes through t(), so it reads in English, Urdu or Arabic.

const TZ = "Asia/Karachi";

export type CardBrand = { name: string; logo_url: string | null; brand_color: string | null };

export function ReportCardSheet({ card, t, locale, brand, compact = false }: { card: ReportCard; t: Tr; locale: Locale; brand: CardBrand; compact?: boolean }) {
  const color = /^#[0-9a-f]{6}$/i.test(brand.brand_color ?? "") ? String(brand.brand_color) : "#0e5a43";
  const day = (iso: string) => fmtDate(locale, iso, "long", TZ);
  const att = card.attendance;
  const scale = GRADE_BANDS.map(([g, from], i) => `${g} ${i === 0 ? `${from}-100` : from === 0 ? `0-${GRADE_BANDS[i - 1][1] - 1}` : `${from}-${GRADE_BANDS[i - 1][1] - 1}`}`).join(", ");

  return (
    <article className={`overflow-hidden rounded-2xl border border-line bg-white print:max-w-none print:rounded-none print:border-0 ${compact ? "p-5 sm:p-6" : "p-5 sm:p-9"}`} style={{ borderTop: `6px solid ${color}` }}>
      <header className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3 border-b border-line pb-5">
        <div className="flex min-w-0 items-center gap-3">
          {brand.logo_url && (
            // eslint-disable-next-line @next/next/no-img-element -- the academy's own uploaded logo, shown as it is
            <img src={brand.logo_url} alt="" className="h-12 w-12 shrink-0 rounded-lg object-contain" />
          )}
          <div className="min-w-0">
            <p className="truncate font-display text-[1.35rem] leading-tight" style={{ color }}><bdi>{brand.name}</bdi></p>
            <p className="text-[0.78rem] font-semibold uppercase tracking-[0.14em] text-ink-soft">{t("Report card")}</p>
          </div>
        </div>
        <div className="text-end">
          <p className="font-display text-[1.25rem] leading-tight"><bdi>{card.title}</bdi></p>
          <p className="text-[0.82rem] text-ink-soft" dir="ltr">{day(card.starts_on)} &ndash; {day(card.ends_on)}</p>
        </div>
      </header>

      <div className="mt-5 flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
        <div className="min-w-0">
          <p className="text-[0.75rem] font-bold uppercase tracking-[0.1em] text-ink-soft">{t("Student")}</p>
          <p className="font-display text-[1.6rem] leading-tight"><bdi>{card.student_name}</bdi></p>
        </div>
        <dl className="flex flex-wrap gap-3 text-center">
          <div className="min-w-[5.5rem] rounded-xl border border-line px-3 py-2">
            <dt className="text-[0.7rem] font-bold uppercase tracking-[0.1em] text-ink-soft">{t("Percentage")}</dt>
            <dd className="font-display text-[1.6rem] leading-none" dir="ltr">{card.percent === null ? "-" : `${figure(card.percent)}%`}</dd>
          </div>
          <div className="min-w-[4.5rem] rounded-xl border border-line px-3 py-2">
            <dt className="text-[0.7rem] font-bold uppercase tracking-[0.1em] text-ink-soft">{t("Grade")}</dt>
            <dd className="font-display text-[1.6rem] leading-none" dir="ltr" style={{ color }}>{card.grade ?? "-"}</dd>
          </div>
          {card.passed !== null && (
            <div className="min-w-[5.5rem] rounded-xl px-3 py-2 text-white" style={{ background: card.passed ? color : "#a1342a" }}>
              <dt className="text-[0.7rem] font-bold uppercase tracking-[0.1em] text-white/80">{t("Result")}</dt>
              <dd className="mt-0.5 text-[1rem] font-bold leading-tight">{card.passed ? t("Passed") : t("Did not pass")}</dd>
            </div>
          )}
        </dl>
      </div>
      <p className="mt-2 text-[0.82rem] text-ink-soft">
        {card.max_total > 0 ? <>{t("{marks} out of {max} marks", { marks: figure(card.marks_total), max: figure(card.max_total) })}. </> : null}
        {t("Pass mark: {n}%", { n: card.pass_percent })}
      </p>

      <ul className="mt-5 divide-y divide-line rounded-xl border border-line">
        {card.subjects.map((s) => (
          <li key={s.subject} className="px-4 py-3">
            <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
              <h3 className="min-w-0 font-semibold"><bdi>{s.subject}</bdi></h3>
              <p className="text-[0.92rem] tabular-nums" dir="ltr">
                {s.max_total > 0 ? (
                  <>
                    <strong>{figure(s.marks_total)}</strong> / {figure(s.max_total)}
                    <span className="mx-1.5 text-ink-soft">&middot;</span>{figure(s.percent)}%
                    <span className="ms-2 inline-block min-w-[2rem] rounded-md px-1.5 py-0.5 text-center text-[0.85rem] font-bold text-white" style={{ background: color }}>{s.grade ?? "-"}</span>
                  </>
                ) : <span className="text-ink-soft">{t("Not marked yet")}</span>}
              </p>
            </div>
            <ul className="mt-1.5 space-y-0.5 text-[0.86rem] text-ink-soft">
              {s.tests.map((x) => (
                <li key={x.id} className="flex flex-wrap items-baseline justify-between gap-x-4">
                  <span className="min-w-0"><bdi>{x.title}</bdi>{x.held_on ? <span className="text-ink-soft/80"> &middot; {fmtDate(locale, x.held_on, "short", TZ)}</span> : null}</span>
                  <span className="tabular-nums" dir="ltr">
                    {x.absent ? t(ATTENDANCE_MSG.absent) : x.marks === null ? t("Not marked yet") : <>{figure(x.marks)} / {figure(x.max)}</>}
                  </span>
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>

      {att && (
        <section className="mt-5" aria-label={t("Attendance")}>
          <h3 className="text-[0.75rem] font-bold uppercase tracking-[0.1em] text-ink-soft">{t("Attendance")}</h3>
          <p className="mt-1 text-[0.92rem]">
            {att.percent !== null && <><strong dir="ltr">{att.percent}%</strong> {t("attended")}. </>}
            <span className="text-ink-soft">
              {t(ATTENDANCE_MSG.present)} {att.present} &middot; {t(ATTENDANCE_MSG.late)} {att.late} &middot; {t(ATTENDANCE_MSG.absent)} {att.absent} &middot; {t(ATTENDANCE_MSG.excused)} {att.excused}
            </span>
          </p>
        </section>
      )}

      {(card.conduct || card.remark) && (
        <section className="mt-5 rounded-xl bg-paper-2 px-4 py-3 print:bg-transparent print:px-0" aria-label={t("Teacher's remark")}>
          {card.conduct && <p className="text-[0.9rem]"><span className="font-semibold">{t("Conduct")}:</span> {t(CONDUCT_MSG[card.conduct])}</p>}
          {card.remark && <p className="mt-1 whitespace-pre-line text-[0.95rem]"><span className="font-semibold">{t("Teacher's remark")}:</span> <bdi>{card.remark}</bdi></p>}
        </section>
      )}

      <footer className="mt-8 grid gap-x-10 gap-y-8 text-[0.8rem] text-ink-soft sm:grid-cols-2">
        <p className="border-t border-ink/40 pt-1.5">{t("Class teacher")}</p>
        <p className="border-t border-ink/40 pt-1.5">{t("Principal")}</p>
        <p className="sm:col-span-2" dir="ltr"><span className="font-semibold">{t("Grading scale")}:</span> {scale}.{card.published_at ? <> <span dir="auto">{t("Issued on {date}", { date: day(card.published_at) })}</span></> : null}</p>
      </footer>
    </article>
  );
}
