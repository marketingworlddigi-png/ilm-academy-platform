import { ConfirmSubmit } from "@/components/dash/confirm-submit";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isLocale } from "@/lib/i18n/config";
import { Flash, flashFrom } from "@/components/admin/ui";
import { Empty, Page, PageHead, Panel, Pill } from "@/components/dash/ui";
import { getAnnouncements, getCourseOptions, requireScope } from "@/modules/academy-platform/data";
import { ago } from "@/modules/academy-platform/format";
import { emailConfigured } from "@/modules/notifications/mailer";
import { getAnnouncementReach } from "@/modules/notifications/data";
import { deleteAnnouncement, postAnnouncement, setAnnouncementPinned } from "../../../academy-platform-actions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Announcements", robots: { index: false, follow: false } };

export default async function AnnouncementsPage({ params, searchParams }: PageProps<"/[locale]/academy/[slug]/announcements">) {
  const { locale, slug } = await params;
  if (!isLocale(locale)) notFound();
  const { academy, migrated } = await requireScope(locale, slug, "announcements");
  const { error, notice } = flashFrom(await searchParams);

  const [items, courses, reach] = migrated ? await Promise.all([getAnnouncements(academy.id), getCourseOptions(academy.id), getAnnouncementReach(academy.id)]) : [null, null, null];
  if (!items) {
    return (
      <Page>
        <PageHead kicker="Announcements" title="Announcements" />
        <Empty icon="alert" title="Announcements need the latest database update">Once it is applied, you can post notices for your students here.</Empty>
      </Page>
    );
  }

  const hidden = (extra: Record<string, string>) => (
    <>
      <input type="hidden" name="locale" value={locale} /><input type="hidden" name="academy_id" value={academy.id} />
      {Object.entries(extra).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
    </>
  );

  return (
    <Page>
      <PageHead kicker="Announcements" title="Notices for your students"
        intro="Post a notice about a holiday, a new class or an exam. Students see it on their learning page for the course it is for, or for every course." />
      <Flash error={error} notice={notice} />

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
        <Panel title="Write an announcement">
          <form action={postAnnouncement} className="space-y-3">
            {hidden({})}
            <div>
              <label className="label" htmlFor="ann-title">Title</label>
              <input className="field" id="ann-title" name="title" required minLength={2} maxLength={140} placeholder="Classes are closed on Friday" />
            </div>
            <div>
              <label className="label" htmlFor="ann-body">Message</label>
              <textarea className="field" id="ann-body" name="body" required minLength={2} maxLength={3000} rows={5} />
            </div>
            <div>
              <label className="label" htmlFor="ann-course">Who is it for?</label>
              <select className="field" id="ann-course" name="course_id" defaultValue="all">
                <option value="all">Every student of the academy</option>
                {(courses ?? []).map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
              </select>
            </div>
            <label className="flex items-center gap-2 text-[0.92rem]"><input type="checkbox" name="pinned" className="h-4 w-4 accent-[var(--primary)]" /> Keep it pinned at the top</label>
            {reach !== null && (
              <div>
                <label className="flex items-center gap-2 text-[0.92rem]"><input type="checkbox" name="send_email" className="h-4 w-4 accent-[var(--primary)]" /> Also send it by email</label>
                <p className="mt-1 ps-6 text-[0.84rem] text-ink-soft">
                  Students and teachers always see it on the site and in their notifications. Ticking this also emails everyone it is for, up to {reach} {reach === 1 ? "person" : "people"} if it is for the whole academy. Anyone who turned emails off is skipped.
                  {!emailConfigured() && " Email sending is not switched on for the platform yet, so emails wait in the queue until it is."}
                </p>
              </div>
            )}
            <button className="btn btn-primary" type="submit">Post announcement</button>
          </form>
        </Panel>

        <div className="space-y-3">
          {items.length === 0 ? (
            <Empty icon="megaphone" title="No announcements yet">Your first notice will appear here and on your students&rsquo; learning pages.</Empty>
          ) : items.map((a) => (
            <article key={a.id} className="rounded-2xl border border-line bg-sheet p-5 shadow-[0_1px_0_rgba(8,50,63,0.04)]">
              <header className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <h2 className="font-display text-[1.2rem] leading-tight text-primary-dark">{a.title}</h2>
                  <p className="mt-0.5 text-[0.84rem] text-ink-soft">{ago(a.created_at)} · {a.courses?.title ?? "Every student"}</p>
                </div>
                {a.pinned && <Pill tone="gold">Pinned</Pill>}
              </header>
              <p className="mt-3 whitespace-pre-wrap text-[0.94rem] leading-relaxed">{a.body}</p>
              <div className="mt-4 flex flex-wrap gap-2">
                <form action={setAnnouncementPinned}>
                  {hidden({ id: a.id, pinned: a.pinned ? "false" : "true" })}
                  <button className="btn btn-ghost !px-3 !py-1.5 text-[0.85rem]" type="submit">{a.pinned ? "Unpin" : "Pin to top"}</button>
                </form>
                <form action={deleteAnnouncement}>
                  {hidden({ id: a.id })}
                  <ConfirmSubmit className="btn btn-ghost !px-3 !py-1.5 text-[0.85rem] text-danger" message="Delete this announcement for good? This cannot be undone.">Delete</ConfirmSubmit>
                </form>
              </div>
            </article>
          ))}
        </div>
      </div>
    </Page>
  );
}
