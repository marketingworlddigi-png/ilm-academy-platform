import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { href, isLocale } from "@/lib/i18n/config";
import { getT } from "@/lib/i18n/t";
import { requireUser } from "@/lib/auth/session";
import { Button, Card, EmptyState } from "@/components/ui";
import { Flash, flashFrom } from "@/components/admin/ui";
import { NoticeList } from "@/components/notice-list";
import { TimeZoneForm } from "@/components/time-zone-form";
import { fallbackZone, zoneLabel } from "@/modules/notifications/copy";
import { getEmailPreference, getNotices, getTimeZonePreference, getUnreadCount, PAGE_SIZE } from "@/modules/notifications/data";
import { markAllRead, setEmailPref, setTimeZone } from "../../notification-actions";

export const dynamic = "force-dynamic";
export async function generateMetadata({ params }: PageProps<"/[locale]/learn/notifications">): Promise<Metadata> {
  const { locale } = await params;
  return { title: getT(isLocale(locale) ? locale : "en-pk")("Notifications"), robots: { index: false, follow: false } };
}

const HERE = "/learn/notifications";

export default async function NotificationsPage({ params, searchParams }: PageProps<"/[locale]/learn/notifications">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = getT(locale);
  await requireUser(locale);
  const sp = await searchParams;
  const { error, notice } = flashFrom(sp);
  // "before" is the time of the last notice already shown; it only ever narrows the list, so a made-up value cannot show anyone else's.
  const before = typeof sp.before === "string" && !Number.isNaN(Date.parse(sp.before)) ? sp.before : null;

  const [rows, unread, emailOn, zone] = await Promise.all([getNotices(before), getUnreadCount(), getEmailPreference(), getTimeZonePreference()]);
  const shown = rows?.slice(0, PAGE_SIZE) ?? [];
  const older = rows && rows.length > PAGE_SIZE ? shown[shown.length - 1]?.created_at : null;

  return (
    <main>
      <section className="khatam page-hero text-white">
        <div className="mx-auto max-w-4xl px-5 py-10 sm:py-12">
          <p className="text-xs font-bold uppercase tracking-widest text-gold">{t("Learn")}</p>
          <h1 className="mt-1 text-3xl font-bold leading-tight sm:text-4xl">{t("Notifications")}</h1>
          <p className="mt-2 max-w-2xl text-white/75">{t("Class reminders, fees, receipts and news from your academy.")}</p>
        </div>
      </section>

      <div className="mx-auto max-w-4xl space-y-6 px-5 py-8 sm:py-10">
        <p className="text-sm">
          <Link className="text-ink-soft underline" href={href(locale, "/learn")}>{t("My learning")}</Link>
          {before ? <> &middot; <Link className="text-ink-soft underline" href={href(locale, HERE)}>{t("Notifications")}</Link></> : null}
        </p>
        <Flash error={error} notice={notice} t={t} />

        <Card className="flex flex-wrap items-center justify-between gap-3 p-4 sm:p-5">
          <div className="min-w-0">
            <h2 className="font-bold">{t("Email notifications")}</h2>
            <p className="text-sm text-muted">{emailOn ? t("Emails are on. You get an email as well as a notice here.") : t("Emails are off. Notices only show here.")}</p>
          </div>
          <form action={setEmailPref}>
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="enabled" value={emailOn ? "0" : "1"} />
            <Button type="submit" variant="outline" size="sm">{emailOn ? t("Turn off emails") : t("Turn on emails")}</Button>
          </form>
        </Card>

        <div id="time-zone" className="scroll-mt-24">
          <Card className="p-4 sm:p-5">
            <h2 className="font-bold">{t("Your time zone")}</h2>
            <p className="text-sm text-muted">{t("Class times in your notices and emails are shown in this time zone. Until you choose one they are shown in {zone}.", { zone: zoneLabel(fallbackZone()) })}</p>
            <TimeZoneForm action={setTimeZone} locale={locale} current={zone} labels={{ choose: t("Choose your time zone"), save: t("Save time zone"), device: t("Use this device's time zone") }} />
          </Card>
        </div>

        {rows === null ? (
          <EmptyState title={t("Notifications are not available yet.")}>{t("Please try again later.")}</EmptyState>
        ) : shown.length === 0 ? (
          <EmptyState title={t("No notifications yet")}>{t("Reminders and news from your academy show up here.")}</EmptyState>
        ) : (
          <section className="space-y-3" aria-label={t("Notifications")}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p role="status" className="text-sm font-semibold text-ink-soft">{unread > 0 ? t("{n} unread", { n: unread }) : null}</p>
              {unread > 0 && (
                <form action={markAllRead}>
                  <input type="hidden" name="locale" value={locale} />
                  <input type="hidden" name="back" value={HERE} />
                  <Button type="submit" variant="ghost" size="sm">{t("Mark all as read")}</Button>
                </form>
              )}
            </div>
            <NoticeList notices={shown} t={t} locale={locale} back={HERE} showAcademy zone={zone} />
            {older && (
              <div className="flex justify-center pt-2">
                <Button href={`${href(locale, HERE)}?before=${encodeURIComponent(older)}`} variant="outline">{t("Show older")}</Button>
              </div>
            )}
          </section>
        )}
      </div>
    </main>
  );
}
