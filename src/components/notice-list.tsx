import type { Locale } from "@/lib/i18n/config";
import type { Tr } from "@/lib/i18n/t";
import { Badge } from "@/components/ui";
import { openNotification } from "@/app/[locale]/notification-actions";
import { fallbackZone, noticeText, whenText } from "@/modules/notifications/copy";
import type { Notice } from "@/modules/notifications/data";

/** A list of notices. Each row is a button: pressing it marks the notice read and goes to the page it is about. */
export function NoticeList({ notices, t, locale, back, showAcademy = false, zone = null }: { notices: Notice[]; t: Tr; locale: Locale; back: string; showAcademy?: boolean; zone?: string | null }) {
  const clock = zone ?? fallbackZone();
  return (
    <ul className="divide-y divide-line overflow-hidden rounded-[14px] border border-line bg-sheet">
      {notices.map((n) => {
        const { title, body } = noticeText(t, n, clock);
        const unread = n.read_at === null;
        return (
          <li key={n.id}>
            <form action={openNotification}>
              <input type="hidden" name="locale" value={locale} />
              <input type="hidden" name="id" value={n.id} />
              <input type="hidden" name="back" value={back} />
              <button type="submit" className="flex w-full items-start gap-3 px-4 py-3.5 text-start transition-colors hover:bg-paper-2 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary">
                <span aria-hidden className={`mt-2 size-2.5 shrink-0 rounded-full ${unread ? "bg-primary" : "bg-transparent"}`} />
                <span className="min-w-0 flex-1">
                  <span className={`block leading-snug ${unread ? "font-bold text-ink" : "font-medium text-ink-soft"}`}><bdi>{title}</bdi></span>
                  {body && <span className="mt-0.5 line-clamp-4 whitespace-pre-line text-sm text-muted"><bdi>{body}</bdi></span>}
                  <span className="mt-1 block text-xs text-muted">
                    {showAcademy && n.academy_name ? <><bdi>{n.academy_name}</bdi> &middot; </> : null}
                    {whenText(t, n.created_at, clock)}
                  </span>
                </span>
                {unread && <Badge tone="green" className="shrink-0">{t("New")}</Badge>}
              </button>
            </form>
          </li>
        );
      })}
    </ul>
  );
}
