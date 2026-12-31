import Link from "next/link";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { href, isLocale } from "@/lib/i18n/config";
import { getT } from "@/lib/i18n/t";
import { requireUser } from "@/lib/auth/session";
import { elsewhereFor, loadRoles } from "@/lib/auth/areas";
import { isAcademyMode } from "@/lib/site-mode";
import { Arrow } from "@/lib/i18n/rich";
import { Button, Card, EmptyState, ProgressBar } from "@/components/ui";
import { getMyAcademies } from "@/modules/academy-platform/student";
import { getMyHifz } from "@/modules/academy-platform/hifz";
import { getMyRecitations } from "@/modules/academy-platform/recitation";
import { getMyLibrary } from "@/modules/academy-platform/library";
import { getMyReviewState } from "@/modules/academy-platform/engagement";
import { getReferralProgram } from "@/modules/academy-platform/referrals";
import { getUnreadCount } from "@/modules/notifications/data";
import { getMyBatchesByCourse } from "@/modules/academy-platform/course-classes";
import { CourseClasses } from "@/components/course-classes";
import { intlTag } from "@/lib/i18n/format";

export const dynamic = "force-dynamic";
export async function generateMetadata({ params }: PageProps<"/[locale]/learn">): Promise<Metadata> {
  const { locale } = await params;
  const t = getT(isLocale(locale) ? locale : "en-pk");
  return { title: t("My learning"), robots: { index: false, follow: false } };
}

type Prog = { total_lessons: number; completed_lessons: number; percent: number };

export default async function LearnPage({ params }: PageProps<"/[locale]/learn">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = getT(locale);
  const { supabase, user } = await requireUser(locale);

  const [{ data: enrolls }, { data: last }] = await Promise.all([
    supabase.from("enrollments").select("course_id, courses!inner(id, slug, title, academies!inner(slug, name))").eq("user_id", user.id).eq("status", "active"),
    supabase.from("lesson_progress").select("lesson_id, course_id, updated_at").eq("user_id", user.id).order("updated_at", { ascending: false }).limit(1),
  ]);

  const mine = await Promise.all((enrolls ?? []).flatMap((e) => {
    const c = [e.courses].flat()[0]; const a = c && [c.academies].flat()[0];
    return c && a ? [{ id: c.id as string, title: c.title as string, academy: a.name as string, base: `/courses/${a.slug}/${c.slug}` }] : [];
  }).map(async (c) => {
    const { data } = await supabase.rpc("course_progress", { p_course: c.id });
    const r = (data as Prog[] | null)?.[0];
    return { ...c, percent: r?.percent ?? 0, done: r?.completed_lessons ?? 0, total: r?.total_lessons ?? 0 };
  }));

  const [academies, unread] = await Promise.all([getMyAcademies(user.id), getUnreadCount()]);
  // On the academy's site this page is the students' own. A teacher, or the person who runs the academy, who has no classes or courses
  // here as a student belongs on their own page, not on an empty "Continue learning" screen.
  if (isAcademyMode() && mine.length === 0 && academies.length === 0) {
    const elsewhere = elsewhereFor(await loadRoles(supabase, user.id), locale);
    if (elsewhere) redirect(elsewhere);
  }
  // The Hifz diary link only appears for a student whose teacher has written in it, so other students are not shown an empty page.
  const hasHifz = (await Promise.all(academies.map((a) => getMyHifz(a.id)))).some((rows) => rows.length > 0);
  // Recitation shows once the database has it (even with no recordings yet), so a student can send the first one.
  const hasRecitation = (await Promise.all(academies.map((a) => getMyRecitations(a.id)))).some((rows) => rows !== null);
  // The library link only appears once a teacher has shared something, so other students are not shown an empty page.
  const hasLibrary = (await Promise.all(academies.map((a) => getMyLibrary(a.id)))).some((rows) => !!rows && rows.length > 0);
  // The review link shows once the database has reviews and the student belongs to an academy; the page itself explains when they may write.
  const hasReview = (await Promise.all(academies.map((a) => getMyReviewState(a.id)))).some((r) => r?.state);
  // The referral link shows only while an academy has switched referrals on (migration 58), so no student is sent to an empty page.
  const hasReferral = (await Promise.all(academies.map((a) => getReferralProgram(a.id)))).some((p) => p?.enabled === true);
  // Under each course: the batch the student is in for it, the teacher and the next class. Null until the database can say (migration 67).
  const batchesByCourse = mine.length > 0 ? await getMyBatchesByCourse(academies) : null;
  const tag = intlTag(locale);
  const lastRow = last?.[0];
  const resume = lastRow ? mine.find((c) => c.id === lastRow.course_id) : undefined;
  const { data: lessonRow } = resume && lastRow ? await supabase.from("lessons").select("title").eq("id", lastRow.lesson_id).maybeSingle() : { data: null };

  return (
    <main>
      <section className="khatam page-hero text-white">
        <div className="mx-auto max-w-6xl px-5 py-10 sm:py-12">
          <p className="text-xs font-bold uppercase tracking-widest text-gold">{t("Learn")}</p>
          <h1 className="mt-1 text-3xl font-bold leading-tight sm:text-4xl">{t("Continue learning")}</h1>
          <p className="mt-2 text-white/75">{t("Pick up where you left off.")}</p>
        </div>
      </section>
      <div className="mx-auto max-w-6xl space-y-10 px-5 py-10">
        {unread > 0 && (
          <Card as="section" className="flex flex-wrap items-center justify-between gap-4 border-gold p-5">
            <p role="status" className="font-bold">{t.n(unread, "{n} new notification", "{n} new notifications")}</p>
            <Button href={href(locale, "/learn/notifications")} variant="outline">{t("Open notifications")}</Button>
          </Card>
        )}
        {resume && lastRow && (
          <Card className="flex flex-wrap items-center justify-between gap-4 border-primary p-5">
            <div className="min-w-0">
              <p className="text-xs font-bold uppercase tracking-wider text-primary">{t("Resume")}</p>
              <p className="mt-1 text-lg font-bold">{lessonRow?.title ?? resume.title}</p>
              <p className="text-sm text-muted">{resume.title} &middot; {resume.academy}</p>
              <ProgressBar value={resume.percent} className="mt-3 w-64 max-w-full" label={t("Course progress")} />
            </div>
            <Button href={href(locale, `${resume.base}/lessons/${lastRow.lesson_id}`)}>{t("Resume lesson")}</Button>
          </Card>
        )}
        {academies.length > 0 && (
          <Card as="section" className="flex flex-wrap items-center justify-between gap-4 p-5">
            <div className="min-w-0">
              <h2 className="font-bold">{t("Classes and fees")}</h2>
              <p className="text-sm text-muted">{t("Your timetable, attendance, fees, receipts and report cards.")}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button href={href(locale, "/learn/classes")} variant="outline">{t("My classes")}</Button>
              <Button href={href(locale, "/learn/fees")} variant="outline">{t("My fees")}</Button>
              <Button href={href(locale, "/learn/report-cards")} variant="outline">{t("My report cards")}</Button>
              {hasHifz && <Button href={href(locale, "/learn/hifz")} variant="outline">{t("My Hifz diary")}</Button>}
              {hasRecitation && <Button href={href(locale, "/learn/recitations")} variant="outline">{t("My recitations")}</Button>}
              {hasLibrary && <Button href={href(locale, "/learn/library")} variant="outline">{t("My library")}</Button>}
              {hasReview && <Button href={href(locale, "/learn/review")} variant="outline">{t("Review my academy")}</Button>}
              {hasReferral && <Button href={href(locale, "/learn/referrals")} variant="outline">{t("Refer a family")}</Button>}
            </div>
          </Card>
        )}
        <section>
          <div className="flex flex-wrap items-end justify-between gap-3">
            <h2 className="text-2xl font-bold">{t("My courses")}</h2>
            <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
              <Link href={href(locale, "/learn/notifications")} className="text-sm font-semibold text-primary hover:underline">{t("Notifications")}</Link>
              <Link href={href(locale, "/account")} className="text-sm font-semibold text-primary hover:underline">{t("Account")} <Arrow /></Link>
            </div>
          </div>
          {mine.length === 0 ? (
            <div className="mt-4"><EmptyState title={t("You are not enrolled in any course yet.")} action={<Button href={href(locale, "/courses")}>{t("Browse courses")}</Button>}>{t("Join a course and your lessons show up here.")}</EmptyState></div>
          ) : (
            <ul className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {mine.map((c) => (
                <Card as="li" key={c.id} className="p-5">
                  <Link href={href(locale, c.base)} className="font-semibold leading-snug text-ink hover:text-primary">{c.title}</Link>
                  <p className="text-sm text-muted">{c.academy}</p>
                  <ProgressBar value={c.percent} className="mt-4" label={t("{title} progress", { title: c.title })} />
                  <p className="mt-1 text-xs text-muted">{t("{done} of {total} lessons", { done: c.done, total: c.total })} &middot; {c.percent}%</p>
                  <CourseClasses rows={batchesByCourse ? (batchesByCourse.get(c.id) ?? []) : null} tell={isAcademyMode()} locale={locale} tag={tag} t={t} />
                </Card>
              ))}
            </ul>
          )}
        </section>
      </div>
    </main>
  );
}
