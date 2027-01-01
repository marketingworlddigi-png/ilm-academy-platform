import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { href, isLocale } from "@/lib/i18n/config";
import { getT } from "@/lib/i18n/t";
import { intlTag } from "@/lib/i18n/format";
import { requireUser } from "@/lib/auth/session";
import { Card, EmptyState, ProgressBar } from "@/components/ui";
import { ClassTimetable } from "@/components/class-timetable";
import { getMyAttendance, getMyBatches } from "@/modules/academy-platform/classroom";
import { getMyBatchesByCourse } from "@/modules/academy-platform/course-classes";
import { isAcademyMode } from "@/lib/site-mode";
import { currentTime } from "@/modules/academy-platform/format";
import { getMyAcademies, getMyClasses } from "@/modules/academy-platform/student";
import { ATTENDANCE_MSG } from "@/modules/academy-platform/student-labels";

export const dynamic = "force-dynamic";
export async function generateMetadata({ params }: PageProps<"/[locale]/learn/classes">): Promise<Metadata> {
  const { locale } = await params;
  return { title: getT(isLocale(locale) ? locale : "en-pk")("My classes"), robots: { index: false, follow: false } };
}

export default async function MyClassesPage({ params }: PageProps<"/[locale]/learn/classes">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = getT(locale);
  const { supabase, user } = await requireUser(locale);
  const tag = intlTag(locale);
  const now = currentTime();

  const academies = await getMyAcademies(user.id);
  const [classes, attendance, batchGroups] = await Promise.all([
    getMyClasses(academies, new Date(now).toISOString()),
    Promise.all(academies.map(async (a) => ({ a, rows: (await getMyAttendance(a.id)) ?? [] }))),
    Promise.all(academies.map(async (a) => ({ a, rows: (await getMyBatches(a.id)) ?? [] }))),
  ]);
  const batches = batchGroups.flatMap(({ a, rows }) => rows.map((b) => ({ ...b, academy_name: a.name })));
  const progress = attendance.filter((x) => x.rows.length > 0);
  const several = academies.length > 1;

  // Enrolled in a course but not in any batch of it: said once, on the academy's own site, so an empty timetable is not a mystery.
  const unplaced: string[] = [];
  if (isAcademyMode()) {
    const [byCourse, { data: enrolled }] = await Promise.all([
      getMyBatchesByCourse(academies),
      supabase.from("enrollments").select("course_id, courses!inner(id, title)").eq("user_id", user.id).eq("status", "active"),
    ]);
    if (byCourse) {
      for (const e of enrolled ?? []) {
        const c = [e.courses].flat()[0];
        if (c && !byCourse.get(String(c.id))?.length) unplaced.push(String(c.title));
      }
    }
  }

  // Only what the timetable draws is handed to the browser. The times are formatted there, in the student's own time zone.
  const rows = classes.map((c) => ({
    id: c.id, title: c.title, batch_name: c.batch_name, academy_name: c.academy_name, note: c.note, has_link: Boolean(c.join_url), starts_at: c.starts_at, ends_at: c.ends_at,
  }));

  return (
    <main>
      <section className="khatam page-hero text-white">
        <div className="mx-auto max-w-4xl px-5 py-10 sm:py-12">
          <p className="text-xs font-bold uppercase tracking-widest text-gold">{t("Learn")}</p>
          <h1 className="mt-1 text-3xl font-bold leading-tight sm:text-4xl">{t("My classes")}</h1>
          <p className="mt-2 max-w-2xl text-white/75">{t("Your timetable, the link to join each class, and how often you have attended.")}</p>
        </div>
      </section>

      <div className="mx-auto max-w-4xl space-y-10 px-5 py-8 sm:py-10">
        <p className="text-sm"><Link className="text-ink-soft underline" href={href(locale, "/learn")}>{t("My learning")}</Link></p>

        {unplaced.length > 0 && (
          <Card className="border-gold p-4 sm:p-5">
            <div className="space-y-2 text-sm">
              {unplaced.map((course) => (
                <p key={course}>{t("You are enrolled in {course}, but you are not in a batch yet. When your academy adds you to one, its classes show here.", { course })}</p>
              ))}
            </div>
          </Card>
        )}

        {batches.length > 0 && (
          <section aria-labelledby="mb-h">
            <h2 id="mb-h" className="text-2xl font-bold">{t("My batches")}</h2>
            <Card className="mt-4 overflow-hidden">
              <ul className="divide-y divide-line">
                {batches.map((b) => (
                  <li key={b.batch_id} className="p-4 sm:p-5">
                    <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                      <p className="font-semibold"><bdi>{b.batch_name}</bdi></p>
                      {b.course_title && <p className="text-sm text-ink-soft"><bdi>{b.course_title}</bdi></p>}
                    </div>
                    <p className="mt-1 text-sm text-ink-soft">
                      {b.teacher_name ? t("Teacher: {name}", { name: b.teacher_name }) : t("Teacher to be confirmed")}
                      {" \u00b7 "}
                      {b.next_class ? t("Your next class is in the timetable below.") : t("No class scheduled yet")}
                      {several && <> {"\u00b7"} <bdi>{b.academy_name}</bdi></>}
                    </p>
                  </li>
                ))}
              </ul>
            </Card>
          </section>
        )}

        <section aria-labelledby="up-h">
          <h2 id="up-h" className="text-2xl font-bold">{t("Coming up")}</h2>
          {rows.length === 0 ? (
            <>
              <p className="mt-1 text-sm text-ink-soft">{t("Times are shown in Pakistan time.")}</p>
              <div className="mt-4"><EmptyState title={t("No classes scheduled")}>{t("When your academy schedules a class, it shows here with the link to join.")}</EmptyState></div>
            </>
          ) : (
            <ClassTimetable
              rows={rows} tag={tag} several={several} now={now} joinBase={href(locale, "/join")}
              labels={{
                today: t("Today"), tomorrow: t("Tomorrow"), live: t("Live now"), join: t("Join class"), noLink: t("No link yet"),
                opensAt: t("Opens at {time}"), ended: t("Class ended"),
                pakistan: t("Times are shown in Pakistan time."), yourZone: t("Times are shown in your time zone: {zone}."),
              }}
            />
          )}
        </section>

        {progress.length > 0 && (
          <section aria-labelledby="att-h">
            <h2 id="att-h" className="text-2xl font-bold">{t("Attendance")}</h2>
            <div className="mt-4 space-y-6">
              {progress.map(({ a, rows }) => (
                <div key={a.id}>
                  {several && <h3 className="mb-2 text-sm font-bold uppercase tracking-wider text-ink-soft"><bdi>{a.name}</bdi></h3>}
                  <Card className="overflow-hidden">
                    <ul className="divide-y divide-line">
                      {rows.map((r) => (
                        <li key={r.batch_id} className="p-4 sm:p-5">
                          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                            <p className="font-semibold"><bdi>{r.batch_name}</bdi></p>
                            <p className="text-sm text-ink-soft">{r.held === 0 ? t("No classes held yet") : t.n(r.held, "{n} class held", "{n} classes held")}</p>
                          </div>
                          {r.percent !== null ? (
                            <>
                              <ProgressBar value={r.percent} className="mt-3" label={t("Attendance in {batch}", { batch: r.batch_name })} />
                              <p className="mt-1.5 text-sm"><strong>{r.percent}%</strong> <span className="text-ink-soft">{t("attended")}</span></p>
                            </>
                          ) : null}
                          {r.held > 0 && (
                            <p className="mt-1 text-sm text-ink-soft">
                              {t(ATTENDANCE_MSG.present)} {r.present} &middot; {t(ATTENDANCE_MSG.late)} {r.late} &middot; {t(ATTENDANCE_MSG.absent)} {r.absent} &middot; {t(ATTENDANCE_MSG.excused)} {r.excused}
                            </p>
                          )}
                        </li>
                      ))}
                    </ul>
                  </Card>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    </main>
  );
}
