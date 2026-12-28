import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { href, isLocale } from "@/lib/i18n/config";
import { getT } from "@/lib/i18n/t";
import { fmtDate } from "@/lib/i18n/format";
import { requireUser } from "@/lib/auth/session";
import { Badge, Card, EmptyState, ProgressBar } from "@/components/ui";
import { Flash, flashFrom } from "@/components/admin/ui";
import { ReportCardSheet } from "@/components/report-card-sheet";
import { idSchema } from "@/modules/catalog/schemas";
import type { MyAttendanceRow } from "@/modules/academy-platform/classroom";
import { formatMoney } from "@/modules/academy-platform/currency";
import { feeCurrency, type MyFeeRow } from "@/modules/academy-platform/fees";
import type { ReportCard } from "@/modules/academy-platform/report-types";
import { getChildAttendance, getChildCards, getChildFees, getMyChildren } from "@/modules/academy-platform/parents";
import { getChildHifz } from "@/modules/academy-platform/hifz";
import type { HifzEntry } from "@/modules/academy-platform/hifz-labels";
import { currentTime, dayKey } from "@/modules/academy-platform/format";
import { HifzDiary } from "@/components/hifz-diary";
import { RELATION_MSG } from "@/modules/academy-platform/parent-labels";
import { ATTENDANCE_MSG, FEE_STATE_BADGE, FEE_STATE_MSG } from "@/modules/academy-platform/student-labels";
import { leaveParentLink } from "../../academy-parents-actions";

export const dynamic = "force-dynamic";
export async function generateMetadata({ params }: PageProps<"/[locale]/parent/[link]">): Promise<Metadata> {
  const { locale } = await params;
  return { title: getT(isLocale(locale) ? locale : "en-pk")("Parent view"), robots: { index: false, follow: false } };
}

/** One child, read only: attendance, fees and published report cards. The database decides what a parent may read; this page only lays it out. */
export default async function ParentChildPage({ params, searchParams }: PageProps<"/[locale]/parent/[link]">) {
  const { locale, link } = await params;
  if (!isLocale(locale)) notFound();
  const id = idSchema.safeParse(link);
  if (!id.success) notFound();
  const t = getT(locale);
  const { supabase } = await requireUser(locale);
  const { error, notice } = flashFrom(await searchParams);

  const child = (await getMyChildren())?.find((c) => c.link_id === id.data);
  if (!child) notFound();

  const live = child.available;
  const [attendance, fees, cards, hifz, brand] = await Promise.all([
    live ? getChildAttendance(child.link_id) : Promise.resolve<MyAttendanceRow[]>([]),
    live ? getChildFees(child.link_id) : Promise.resolve<MyFeeRow[]>([]),
    live ? getChildCards(child.link_id) : Promise.resolve<ReportCard[]>([]),
    live ? getChildHifz(child.link_id) : Promise.resolve<HifzEntry[]>([]),
    live ? supabase.from("academies").select("logo_url, brand_color").eq("id", child.academy_id).maybeSingle().then((r) => r.data) : Promise.resolve(null),
  ]);

  const day = (iso: string) => fmtDate(locale, iso, "short", "Asia/Karachi");
  // One total for each currency the fees are in (normally just one).
  const owedBy: Record<string, number> = {};
  for (const f of fees) owedBy[feeCurrency(f)] = (owedBy[feeCurrency(f)] ?? 0) + Math.max(0, f.balance_paisa);
  const owedText = Object.entries(owedBy).filter(([, v]) => v > 0).map(([c, v]) => formatMoney(v, c)).join(" + ");
  const owed = Object.values(owedBy).reduce((s, v) => s + v, 0);
  const overdue = fees.filter((f) => f.state === "overdue").length;

  return (
    <main>
      <section className="khatam page-hero text-white">
        <div className="mx-auto max-w-4xl px-5 py-10 sm:py-12">
          <p className="text-xs font-bold uppercase tracking-widest text-gold">{t("Parent view")} &middot; {t(RELATION_MSG[child.relation])}</p>
          <h1 className="mt-1 text-3xl font-bold leading-tight sm:text-4xl"><bdi>{child.student_name}</bdi></h1>
          <p className="mt-2 max-w-2xl text-white/75"><bdi>{child.academy_name}</bdi></p>
        </div>
      </section>

      <div className="mx-auto max-w-4xl space-y-10 px-5 py-8 sm:py-10">
        <p className="text-sm"><Link className="text-ink-soft underline" href={href(locale, "/parent")}>{t("All children")}</Link></p>
        <Flash error={error} notice={notice} t={t} />

        {!child.available ? (
          <EmptyState title={t("Nothing to show right now")}>{t("Nothing to show right now. Please contact {academy}.", { academy: child.academy_name })}</EmptyState>
        ) : (
          <>
            <section aria-labelledby="att-h">
              <h2 id="att-h" className="text-2xl font-bold">{t("Attendance")}</h2>
              {attendance.length === 0 ? (
                <div className="mt-4"><EmptyState title={t("No attendance yet")}>{t("Attendance appears here once your child's classes have started.")}</EmptyState></div>
              ) : (
                <Card className="mt-4 overflow-hidden">
                  <ul className="divide-y divide-line">
                    {attendance.map((r) => (
                      <li key={r.batch_id} className="p-4 sm:p-5">
                        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                          <p className="font-semibold"><bdi>{r.batch_name}</bdi></p>
                          <p className="text-sm text-ink-soft">{r.held === 0 ? t("No classes held yet") : t.n(r.held, "{n} class held", "{n} classes held")}</p>
                        </div>
                        {r.percent !== null && (
                          <>
                            <ProgressBar value={r.percent} className="mt-3" label={t("Attendance in {batch}", { batch: r.batch_name })} />
                            <p className="mt-1.5 text-sm"><strong>{r.percent}%</strong> <span className="text-ink-soft">{t("attended")}</span></p>
                          </>
                        )}
                        {r.held > 0 && (
                          <p className="mt-1 text-sm text-ink-soft">
                            {t(ATTENDANCE_MSG.present)} {r.present} &middot; {t(ATTENDANCE_MSG.late)} {r.late} &middot; {t(ATTENDANCE_MSG.absent)} {r.absent} &middot; {t(ATTENDANCE_MSG.excused)} {r.excused}
                          </p>
                        )}
                      </li>
                    ))}
                  </ul>
                </Card>
              )}
            </section>

            <section aria-labelledby="fee-h">
              <h2 id="fee-h" className="text-2xl font-bold">{t("Fees")}</h2>
              {fees.length === 0 ? (
                <div className="mt-4"><EmptyState title={t("No fees yet")}>{t("When the academy charges a fee, it shows here.")}</EmptyState></div>
              ) : (
                <>
                  <p role="status" className="mt-3 text-[0.95rem] text-ink-soft">
                    {owed > 0
                      ? <>{t("Still to pay")}: <strong className="text-ink"><bdi>{owedText}</bdi></strong>{overdue > 0 ? <> &middot; <span className="font-semibold text-danger">{t.n(overdue, "{n} fee is overdue", "{n} fees are overdue")}</span></> : null}</>
                      : t("Nothing is owed right now.")}
                  </p>
                  <Card className="mt-3 overflow-hidden">
                    <ul className="divide-y divide-line">
                      {fees.map((f) => {
                        const money = (minor: number) => formatMoney(minor, feeCurrency(f));
                        return (
                        <li key={f.fee_id} className="p-4 sm:p-5">
                          <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
                            <div className="min-w-0">
                              <p className="font-semibold"><bdi>{f.title}</bdi>{f.installment_of > 1 ? <span className="font-normal text-ink-soft"> &middot; {t("Instalment {no} of {of}", { no: f.installment_no, of: f.installment_of })}</span> : null}</p>
                              <p className="text-sm text-ink-soft">{t("Due {date}", { date: day(f.due_on) })}</p>
                            </div>
                            <Badge tone={FEE_STATE_BADGE[f.state]}>{t(FEE_STATE_MSG[f.state])}</Badge>
                          </div>
                          <dl className="mt-3 grid grid-cols-2 gap-x-6 gap-y-1.5 text-[0.9rem] sm:grid-cols-4">
                            <div><dt className="text-ink-soft">{t("Fee")}</dt><dd className="font-medium"><bdi>{money(f.net_paisa)}</bdi></dd></div>
                            <div><dt className="text-ink-soft">{t("Paid")}</dt><dd className="font-medium"><bdi>{money(f.paid_paisa)}</bdi></dd></div>
                            <div><dt className="text-ink-soft">{t("Waiting for approval")}</dt><dd className="font-medium"><bdi>{money(f.pending_paisa)}</bdi></dd></div>
                            <div><dt className="text-ink-soft">{t("Still to pay")}</dt><dd className="font-semibold"><bdi>{money(f.balance_paisa)}</bdi></dd></div>
                          </dl>
                        </li>
                        );
                      })}
                    </ul>
                  </Card>
                  <p className="mt-3 text-sm text-ink-soft">{t("Fees are paid from your child's own account, or directly at the academy.")}</p>
                </>
              )}
            </section>

            {hifz.length > 0 && (
              <section aria-labelledby="hz-h" className="space-y-4">
                <h2 id="hz-h" className="text-2xl font-bold">{t("Hifz diary")}</h2>
                <HifzDiary entries={hifz} t={t} locale={locale} today={dayKey(new Date(currentTime()).toISOString())} />
              </section>
            )}

            <section aria-labelledby="rc-h" className="space-y-6">
              <h2 id="rc-h" className="text-2xl font-bold">{t("Report cards")}</h2>
              {cards.length === 0 ? (
                <EmptyState title={t("No report cards yet")}>{t("When the academy publishes the results of a term, the report card appears here.")}</EmptyState>
              ) : (
                cards.map((c) => (
                  <div key={c.term_id}>
                    <div className="mb-3 flex justify-end">
                      <Link className="btn btn-ghost" href={href(locale, `/print/report-card/${c.term_id}/${c.student_id}`)} target="_blank">{t("Print or save as PDF")}</Link>
                    </div>
                    <ReportCardSheet card={c} t={t} locale={locale} brand={{ name: child.academy_name, logo_url: brand?.logo_url ?? null, brand_color: brand?.brand_color ?? null }} compact />
                  </div>
                ))
              )}
            </section>
          </>
        )}

        <section aria-labelledby="stop-h" className="border-t border-line pt-6">
          <h2 id="stop-h" className="text-lg font-bold">{t("Stop following this student")}</h2>
          <p className="mt-1 max-w-2xl text-sm text-ink-soft">{t("You will no longer see this student here. The academy can give you a new code later.")}</p>
          <form action={leaveParentLink} className="mt-3">
            <input type="hidden" name="locale" value={locale} /><input type="hidden" name="link_id" value={child.link_id} />
            <button className="btn btn-ghost" type="submit">{t("Stop following")}</button>
          </form>
        </section>
      </div>
    </main>
  );
}
