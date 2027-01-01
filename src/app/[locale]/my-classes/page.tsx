import Link from "next/link";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { href, isLocale } from "@/lib/i18n/config";
import { intlTag } from "@/lib/i18n/format";
import { getSessionUser } from "@/lib/auth/session";
import { areasFor, loadRoles } from "@/lib/auth/areas";
import { loginUrl } from "@/lib/auth/return-path";
import { Flash, flashFrom } from "@/components/admin/ui";
import { Badge, Button, Card, EmptyState } from "@/components/ui";
import { ClassTimetable } from "@/components/class-timetable";
import { LocalWhen } from "@/components/local-when";
import { BATCH_LABEL } from "@/modules/academy-platform/classroom";
import { currentTime } from "@/modules/academy-platform/format";
import { getMyTeaching, getTeachingAcademies } from "@/modules/academy-platform/teaching";
import { sessionsToMark, upcomingSessions } from "@/modules/academy-platform/teaching-rules";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "My classes", robots: { index: false, follow: false } };

export default async function TeacherClassesPage({ params, searchParams }: PageProps<"/[locale]/my-classes">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const { supabase, user } = await getSessionUser();
  if (!user) redirect(loginUrl(locale, href(locale, "/my-classes")));
  const { error, notice } = flashFrom(await searchParams);
  const tag = intlTag(locale);
  const now = currentTime();

  const academies = await getTeachingAcademies(user.id);
  const batches = academies.length ? await getMyTeaching(user.id, academies) : [];
  // Someone who is not a teacher (a student who used "Teacher login", an academy administrator) is told so and shown their own page.
  const ownArea = academies.length === 0 ? areasFor(await loadRoles(supabase, user.id), locale)[0] : null;
  const several = academies.length > 1;

  const toMark = batches
    .flatMap((b) => sessionsToMark(b.sessions, now).map((s) => ({ s, b })))
    .sort((x, y) => Date.parse(y.s.starts_at) - Date.parse(x.s.starts_at))
    .slice(0, 20);

  // Only what the timetable draws is handed to the browser; the meeting link itself stays on the server. A class without a link of its own uses the batch's link.
  const rows = batches
    .flatMap((b) => upcomingSessions(b.sessions, now).map((s) => ({
      id: s.id, title: s.title, batch_name: b.batch.name, academy_name: b.academy.name, note: s.note,
      has_link: Boolean(s.join_url ?? b.batch.join_url), starts_at: s.starts_at, ends_at: s.ends_at,
      attend_href: href(locale, `/my-classes/${b.batch.id}/attendance/${s.id}`),
    })))
    .sort((x, y) => Date.parse(x.starts_at) - Date.parse(y.starts_at))
    .slice(0, 40);

  return (
    <main>
      <section className="khatam page-hero text-white">
        <div className="mx-auto max-w-4xl px-5 py-10 sm:py-12">
          <p className="text-xs font-bold uppercase tracking-widest text-gold">Teacher</p>
          <h1 className="mt-1 text-3xl font-bold leading-tight sm:text-4xl">My classes</h1>
          <p className="mt-2 max-w-2xl text-white/75">The classes you teach, the link to join each one, and the attendance sheet for the classes that are done.</p>
        </div>
      </section>

      <div className="mx-auto max-w-4xl space-y-10 px-5 py-8 sm:py-10">
        <Flash error={error} notice={notice} />

        {academies.length === 0 ? (
          <EmptyState
            title="This account is not set up as a teacher yet"
            action={ownArea ? <Button href={ownArea.href}>{ownArea.key === "any" ? "Go to my area" : `Open my ${ownArea.label.toLowerCase()}`}</Button> : undefined}
          >
            This page is for teachers. The academy adds a teacher by sending an invitation to their email address; once you have accepted it and signed in with that same address, your classes appear here.
            {user.email ? <> You are signed in as <strong><bdi>{user.email}</bdi></strong>.</> : null}
          </EmptyState>
        ) : batches.length === 0 ? (
          <EmptyState title="No batch has been given to you yet">
            When the academy assigns you a batch, its classes, students and join link show here.
          </EmptyState>
        ) : (
          <>
            {toMark.length > 0 && (
              <section aria-labelledby="mark-h">
                <h2 id="mark-h" className="text-2xl font-bold">Waiting for attendance</h2>
                <p className="mt-1 text-sm text-ink-soft">Classes that have started and have no attendance saved yet.</p>
                <Card className="mt-4 overflow-hidden">
                  <ul className="divide-y divide-line">
                    {toMark.map(({ s, b }) => (
                      <li key={s.id} className="flex flex-wrap items-center justify-between gap-x-5 gap-y-3 p-4 sm:p-5">
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-primary"><LocalWhen iso={s.starts_at} tag={tag} /></p>
                          <p className="mt-0.5 font-semibold"><bdi>{s.title}</bdi></p>
                          <p className="text-sm text-ink-soft"><bdi>{b.batch.name}</bdi>{several ? <> &middot; <bdi>{b.academy.name}</bdi></> : null}</p>
                        </div>
                        <Link className="btn btn-primary" href={href(locale, `/my-classes/${b.batch.id}/attendance/${s.id}`)}>Take attendance</Link>
                      </li>
                    ))}
                  </ul>
                </Card>
              </section>
            )}

            <section aria-labelledby="up-h">
              <h2 id="up-h" className="text-2xl font-bold">Coming up</h2>
              {rows.length === 0 ? (
                <div className="mt-4"><EmptyState title="No classes scheduled">When the academy schedules a class for your batch, it shows here with the link to join.</EmptyState></div>
              ) : (
                <ClassTimetable
                  rows={rows} tag={tag} several={several} now={now} role="teacher" joinBase={href(locale, "/join")}
                  labels={{
                    today: "Today", tomorrow: "Tomorrow", live: "Live now", join: "Join class", noLink: "No link yet",
                    opensAt: "Opens at {time}", ended: "Class ended", start: "Start class", attendance: "Take attendance",
                    pakistan: "Times are shown in Pakistan time.", yourZone: "Times are shown in your time zone: {zone}.",
                  }}
                />
              )}
            </section>

            <section aria-labelledby="batch-h">
              <h2 id="batch-h" className="text-2xl font-bold">Your batches</h2>
              <div className="mt-4 space-y-4">
                {batches.map(({ batch, academy, roster }) => (
                  <Card key={batch.id} as="article" className="p-4 sm:p-5">
                    <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
                      <div className="min-w-0">
                        <h3 className="text-lg font-bold"><bdi>{batch.name}</bdi></h3>
                        <p className="text-sm text-ink-soft">
                          {batch.course_title ? <bdi>{batch.course_title}</bdi> : "No course set"}
                          {several ? <> &middot; <bdi>{academy.name}</bdi></> : null}
                        </p>
                      </div>
                      <Badge tone={batch.status === "running" ? "green" : "neutral"}>{BATCH_LABEL[batch.status]}</Badge>
                    </div>
                    <p className="mt-3 text-sm">
                      <strong>{roster.length}</strong> <span className="text-ink-soft">{roster.length === 1 ? "student" : "students"}</span>
                      {batch.join_url
                        ? <> &middot; <span className="text-ink-soft">Class link is set</span></>
                        : <> &middot; <span className="font-semibold text-danger">No class link yet. Ask the academy to add one.</span></>}
                    </p>
                    {roster.length > 0 && (
                      <details className="mt-3">
                        <summary className="cursor-pointer text-sm font-semibold text-primary">Show students</summary>
                        <ul className="mt-2 grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
                          {roster.map((r) => <li key={r.student_id}><bdi>{r.full_name}</bdi></li>)}
                        </ul>
                      </details>
                    )}
                  </Card>
                ))}
              </div>
            </section>
          </>
        )}
      </div>
    </main>
  );
}
