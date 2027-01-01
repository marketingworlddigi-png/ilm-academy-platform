import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { href, isLocale } from "@/lib/i18n/config";
import { getT } from "@/lib/i18n/t";
import { intlTag } from "@/lib/i18n/format";
import { requireUser } from "@/lib/auth/session";
import { ClassesView } from "@/components/student/classes-view";
import { getMyAttendance, getMyBatches } from "@/modules/academy-platform/classroom";
import { getMyBatchesByCourse } from "@/modules/academy-platform/course-classes";
import { isAcademyMode } from "@/lib/site-mode";
import { currentTime } from "@/modules/academy-platform/format";
import { getMyAcademies, getMyClasses } from "@/modules/academy-platform/student";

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
    <ClassesView
      t={t} tag={tag} now={now} joinBase={href(locale, "/join")} several={several}
      rows={rows} batches={batches} unplaced={unplaced}
      attendance={progress.map(({ a, rows: recs }) => ({ academy_id: a.id, academy_name: a.name, rows: recs }))}
    />
  );
}
