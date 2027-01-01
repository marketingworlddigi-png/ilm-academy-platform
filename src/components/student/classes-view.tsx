import { Empty, Page, PageHead, Panel, Pill, Stat } from "@/components/dash/ui";
import { ProgressBar } from "@/components/ui";
import { ClassTimetable, type TimetableRow } from "@/components/class-timetable";
import type { MyAttendanceRow, MyBatchRow } from "@/modules/academy-platform/classroom";
import { ATTENDANCE_MSG } from "@/modules/academy-platform/student-labels";
import type { getT } from "@/lib/i18n/t";

export type ClassesBatch = MyBatchRow & { academy_name: string };
export type ClassesAttendance = { academy_id: string; academy_name: string; rows: MyAttendanceRow[] };

const WEEK_MS = 7 * 24 * 3600_000;

/** One figure for the stat tile: each batch's percentage weighted by how many classes it has held, or null before any class was held. */
export function overallAttendance(groups: ClassesAttendance[]): number | null {
  let held = 0, sum = 0;
  for (const g of groups) for (const r of g.rows) if (r.percent !== null && r.held > 0) { held += r.held; sum += r.percent * r.held; }
  return held === 0 ? null : Math.round(sum / held);
}

/**
 * The student's Classes page, as a dashboard: four figures across the top, the timetable as the main column and the student's batches
 * and attendance beside it. It only draws what it is given, so the page can load the data and a preview can hand it made-up data.
 */
export function ClassesView({ t, tag, now, joinBase, several, rows, batches, attendance, unplaced }: {
  t: ReturnType<typeof getT>; tag: string; now: number; joinBase: string; several: boolean;
  rows: TimetableRow[]; batches: ClassesBatch[]; attendance: ClassesAttendance[]; unplaced: string[];
}) {
  const week = rows.filter((r) => new Date(r.starts_at).getTime() < now + WEEK_MS).length;
  const overall = overallAttendance(attendance);
  const withRecords = attendance.filter((g) => g.rows.length > 0);

  return (
    <Page>
      <PageHead kicker={t("Student area")} title={t("My classes")} intro={t("Your timetable, the link to join each class, and how often you have attended.")} />

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <Stat label={t("Classes this week")} value={week} hint={t("In the next 7 days")} icon="clock" />
        <Stat label={t("Classes to come")} value={rows.length} hint={rows.length === 0 ? t("None scheduled yet") : t("All scheduled classes")} icon="play" />
        <Stat label={t("My batches")} value={batches.length} hint={batches.length === 0 ? t("Not in a batch yet") : t("Where you are placed")} icon="layers" />
        <Stat label={t("Attendance")} value={overall === null ? "-" : `${overall}%`} hint={overall === null ? t("No classes held yet") : t("Across all your batches")} icon="chart" tone={overall !== null && overall < 75 ? "warn" : "neutral"} />
      </div>

      {unplaced.length > 0 && (
        <Panel className="mt-6 !border-gold" title={t("Not in a batch yet")}>
          <div className="space-y-2 text-[1rem] leading-relaxed">
            {unplaced.map((course) => (
              <p key={course}>{t("You are enrolled in {course}, but you are not in a batch yet. When your academy adds you to one, its classes show here.", { course })}</p>
            ))}
          </div>
        </Panel>
      )}

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)] lg:items-start">
        <Panel title={t("Coming up")}>
          {rows.length === 0 ? (
            <>
              <p className="text-[0.95rem] text-ink-soft">{t("Times are shown in Pakistan time.")}</p>
              <div className="mt-4"><Empty icon="clock" title={t("No classes scheduled")}>{t("When your academy schedules a class, it shows here with the link to join.")}</Empty></div>
            </>
          ) : (
            <ClassTimetable
              rows={rows} tag={tag} several={several} now={now} joinBase={joinBase} flat initialDays={3}
              labels={{
                today: t("Today"), tomorrow: t("Tomorrow"), live: t("Live now"), join: t("Join class"), noLink: t("No link yet"),
                opensAt: t("Opens at {time}"), ended: t("Class ended"),
                pakistan: t("Times are shown in Pakistan time."), yourZone: t("Times are shown in your time zone: {zone}."),
                next: t("Next class"), showLater: t("Show later classes ({n})"), showFewer: t("Show fewer"),
              }}
            />
          )}
        </Panel>

        <div className="space-y-6">
          <Panel title={t("My batches")} flush>
            {batches.length === 0 ? (
              <div className="p-5 pt-2"><Empty icon="layers" title={t("Not in a batch yet")}>{t("When your academy places you in a batch, it shows here with your teacher.")}</Empty></div>
            ) : (
              <ul className="divide-y divide-line">
                {batches.map((b) => (
                  <li key={b.batch_id} className="px-5 py-4 sm:px-6">
                    <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1.5">
                      <p className="min-w-0 text-[1.05rem] font-semibold"><bdi>{b.batch_name}</bdi></p>
                      <span className="flex flex-wrap items-center gap-1.5">
                        {b.batch_kind === "one_to_one" && <Pill tone="info">{t("One-to-one")}</Pill>}
                        <Pill tone={b.next_class ? "ok" : "neutral"}>{b.next_class ? t("Class scheduled") : t("No class scheduled yet")}</Pill>
                      </span>
                    </div>
                    {b.course_title && <p className="mt-0.5 text-[0.95rem] text-ink-soft"><bdi>{b.course_title}</bdi></p>}
                    <p className="mt-1 text-[0.95rem] text-ink-soft">
                      {b.teacher_name ? t("Teacher: {name}", { name: b.teacher_name }) : t("Teacher to be confirmed")}
                      {several && <> {"\u00b7"} <bdi>{b.academy_name}</bdi></>}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          {withRecords.length > 0 && (
            <Panel title={t("Attendance")} flush>
              {withRecords.map(({ academy_id, academy_name, rows: recs }) => (
                <div key={academy_id}>
                  {several && <h3 className="px-5 pt-2 text-[0.85rem] font-bold uppercase tracking-wider text-ink-soft sm:px-6"><bdi>{academy_name}</bdi></h3>}
                  <ul className="divide-y divide-line">
                    {recs.map((r) => (
                      <li key={r.batch_id} className="px-5 py-4 sm:px-6">
                        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                          <p className="text-[1.02rem] font-semibold"><bdi>{r.batch_name}</bdi></p>
                          <p className="text-[0.92rem] text-ink-soft">{r.held === 0 ? t("No classes held yet") : t.n(r.held, "{n} class held", "{n} classes held")}</p>
                        </div>
                        {r.percent !== null && (
                          <>
                            <ProgressBar value={r.percent} className="mt-3" label={t("Attendance in {batch}", { batch: r.batch_name })} />
                            <p className="mt-1.5 text-[0.98rem]"><strong>{r.percent}%</strong> <span className="text-ink-soft">{t("attended")}</span></p>
                          </>
                        )}
                        {r.held > 0 && (
                          <p className="mt-1 text-[0.92rem] text-ink-soft">
                            {t(ATTENDANCE_MSG.present)} {r.present} &middot; {t(ATTENDANCE_MSG.late)} {r.late} &middot; {t(ATTENDANCE_MSG.absent)} {r.absent} &middot; {t(ATTENDANCE_MSG.excused)} {r.excused}
                          </p>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </Panel>
          )}
        </div>
      </div>
    </Page>
  );
}
