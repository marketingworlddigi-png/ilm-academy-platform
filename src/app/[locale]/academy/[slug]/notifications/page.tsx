import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isLocale } from "@/lib/i18n/config";
import { getT } from "@/lib/i18n/t";
import { Flash, flashFrom } from "@/components/admin/ui";
import { Empty, Page, PageHead, Panel, Pill } from "@/components/dash/ui";
import { NoticeList } from "@/components/notice-list";
import { requireAcademyAccess } from "@/modules/academy-platform/data";
import { getEmailStatus, getNotices, getTimeZonePreference, getUnreadCount } from "@/modules/notifications/data";
import { emailConfigured } from "@/modules/notifications/mailer";
import { markAllRead } from "../../../notification-actions";
import { retryFailedEmails } from "../../../academy-platform-actions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Notifications", robots: { index: false, follow: false } };

export default async function AcademyNotificationsPage({ params, searchParams }: PageProps<"/[locale]/academy/[slug]/notifications">) {
  const { locale, slug } = await params;
  if (!isLocale(locale)) notFound();
  // Every kind of staff member has this page: it only shows the notices addressed to the signed-in person.
  const { academy, migrated, access } = await requireAcademyAccess(locale, slug);
  const { error, notice } = flashFrom(await searchParams);
  // Staff pages are in plain English whatever language the site is browsed in.
  const t = getT("en-pk");
  const back = `/academy/${academy.slug}/notifications`;

  const [notices, unread, mail, zone] = migrated ? await Promise.all([getNotices(null, academy.id), getUnreadCount(academy.id), access.full ? getEmailStatus(academy.id) : null, getTimeZonePreference()]) : [null, 0, null, null];
  if (!notices) {
    return (
      <Page>
        <PageHead kicker="Notifications" title="Notifications" />
        <Empty icon="alert" title="Notifications need the latest database update">Once it is applied, new admission requests, payments to check and your own announcements show up here.</Empty>
      </Page>
    );
  }
  const unreadIds = notices.filter((n) => n.read_at === null).map((n) => n.id);
  const failed = mail?.failed ?? 0;

  return (
    <Page narrow>
      <PageHead kicker="Notifications" title="What needs your attention"
        intro="New admission requests, payments waiting for you to check, and reminders for your classes. Press a notice to open the page it is about."
        actions={unreadIds.length > 0 ? (
          <form action={markAllRead}>
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="back" value={back} />
            {unreadIds.map((id) => <input key={id} type="hidden" name="id" value={id} />)}
            <button className="btn btn-ghost" type="submit">Mark all as read</button>
          </form>
        ) : undefined} />
      <Flash error={error} notice={notice} />

      <div className="mt-6 space-y-6">
        {notices.length === 0 ? (
          <Empty icon="bell" title="Nothing yet">When a student applies, sends a payment or something else needs you, it appears here.</Empty>
        ) : (
          <div className="space-y-2">
            {unread > 0 && <p role="status" className="text-[0.85rem] font-semibold text-ink-soft">{unread} unread</p>}
            <NoticeList notices={notices} t={t} locale={locale} back={back} zone={zone} />
          </div>
        )}

        {mail && (
          <Panel title="Emails to your students" hint="The last 30 days. Emails go out within about 15 minutes of the event.">
            <dl className="grid grid-cols-3 gap-3 text-center">
              <div className="rounded-xl bg-paper-2 p-3"><dt className="text-[0.78rem] font-semibold text-ink-soft">Waiting</dt><dd className="font-display text-[1.6rem] leading-none text-primary-dark">{mail.queued ?? 0}</dd></div>
              <div className="rounded-xl bg-paper-2 p-3"><dt className="text-[0.78rem] font-semibold text-ink-soft">Sent</dt><dd className="font-display text-[1.6rem] leading-none text-primary-dark">{mail.sent ?? 0}</dd></div>
              <div className="rounded-xl bg-paper-2 p-3"><dt className="text-[0.78rem] font-semibold text-ink-soft">Failed</dt><dd className={`font-display text-[1.6rem] leading-none ${failed > 0 ? "text-danger" : "text-primary-dark"}`}>{failed}</dd></div>
            </dl>
            {!emailConfigured() && (
              <p className="mt-3 text-[0.85rem] text-ink-soft"><Pill tone="warn">Not switched on</Pill> Email sending is not switched on for the platform yet. Emails wait in the queue and are sent as soon as it is, so nothing is lost.</p>
            )}
            {failed > 0 && (
              <div className="mt-3 space-y-2">
                {mail.last_error && <p className="text-[0.85rem] text-danger">Last problem: {mail.last_error}</p>}
                <form action={retryFailedEmails}>
                  <input type="hidden" name="locale" value={locale} /><input type="hidden" name="academy_id" value={academy.id} />
                  <button className="btn btn-ghost" type="submit">Send the failed emails again</button>
                </form>
              </div>
            )}
          </Panel>
        )}
      </div>
    </Page>
  );
}
