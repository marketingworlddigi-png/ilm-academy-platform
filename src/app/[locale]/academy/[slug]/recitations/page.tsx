import { ConfirmSubmit } from "@/components/dash/confirm-submit";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isLocale } from "@/lib/i18n/config";
import { Flash, flashFrom } from "@/components/admin/ui";
import { Empty, Page, PageHead, Panel, Pill, Stat } from "@/components/dash/ui";
import { requireScope } from "@/modules/academy-platform/data";
import { getRecitationInbox, recitationUrls } from "@/modules/academy-platform/recitation";
import { clock, type InboxRecitation } from "@/modules/academy-platform/recitation-labels";
import { HIFZ_QUALITIES, QUALITY_LABEL, type HifzQuality } from "@/modules/academy-platform/hifz-labels";
import { ago, currentTime } from "@/modules/academy-platform/format";
import { deleteRecitationStaff, reviewRecitation } from "../../../academy-recitation-actions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Recitations", robots: { index: false, follow: false } };

const TONE: Record<HifzQuality, "ok" | "info" | "warn" | "bad"> = { excellent: "ok", good: "info", fair: "warn", weak: "bad" };

export default async function RecitationsPage({ params, searchParams }: PageProps<"/[locale]/academy/[slug]/recitations">) {
  const { locale, slug } = await params;
  if (!isLocale(locale)) notFound();
  const { academy, migrated } = await requireScope(locale, slug, "classes");
  const { error, notice } = flashFrom(await searchParams);

  const rows = migrated ? await getRecitationInbox(academy.id) : null;
  if (!rows) {
    return (
      <Page>
        <PageHead kicker="Recitations" title="Student recitations" />
        <Empty icon="alert" title="Recitations need the latest database update">Once it is applied, students can record their recitation in the browser, and you can listen and reply here.</Empty>
      </Page>
    );
  }

  const now = currentTime();
  const waiting = rows.filter((r) => r.status === "submitted");
  const done = rows.filter((r) => r.status === "reviewed");
  const oldest = waiting.length ? waiting[0].created_at : null;
  const urls = await recitationUrls(rows.map((r) => r.audio_path));

  /** The reply form. Used for a new reply and, tucked away, to change one already sent. */
  const replyForm = (r: InboxRecitation) => (
    <form action={reviewRecitation} className="space-y-3">
      <input type="hidden" name="locale" value={locale} /><input type="hidden" name="academy_id" value={academy.id} /><input type="hidden" name="id" value={r.id} />
      <div className="grid gap-3 sm:grid-cols-[12rem_minmax(0,1fr)]">
        <div>
          <label className="label" htmlFor={`rc-rating-${r.id}`}>How it went</label>
          <select className="field" id={`rc-rating-${r.id}`} name="rating" defaultValue={r.rating ?? "good"}>
            {HIFZ_QUALITIES.map((q) => <option key={q} value={q}>{QUALITY_LABEL[q]}</option>)}
          </select>
        </div>
        <div>
          <label className="label" htmlFor={`rc-fb-${r.id}`}>Feedback for the student (optional)</label>
          <textarea className="field min-h-24" id={`rc-fb-${r.id}`} name="feedback" maxLength={1000} defaultValue={r.feedback ?? ""}
            placeholder="For example: Good flow. Watch the madd in the second ayah and repeat it slowly." />
        </div>
      </div>
      <button className="btn btn-primary" type="submit">{r.status === "reviewed" ? "Save changes" : "Send reply"}</button>
    </form>
  );

  const remove = (r: InboxRecitation) => (
    <form action={deleteRecitationStaff}>
      <input type="hidden" name="locale" value={locale} /><input type="hidden" name="academy_id" value={academy.id} /><input type="hidden" name="id" value={r.id} />
      <ConfirmSubmit className="text-sm font-semibold text-danger underline underline-offset-2" message="Delete this recording for good? This cannot be undone.">Delete this recording</ConfirmSubmit>
    </form>
  );

  const player = (r: InboxRecitation) => {
    const url = urls[r.audio_path];
    return url
      ? <audio controls preload="none" src={url} className="w-full" aria-label={`Recording by ${r.student_name}: ${r.title}`} />
      : <p className="text-sm text-ink-soft">The audio file could not be loaded. Refresh the page to try again.</p>;
  };

  return (
    <Page>
      <PageHead kicker="Recitations" title="Student recitations"
        intro="Students record themselves reciting and send it to you. Listen, choose how it went and write feedback. The student is told when you reply." />
      <Flash error={error} notice={notice} />

      {rows.length === 0 ? (
        <Empty icon="book" title="No recordings yet">When a student sends a recitation, it appears here and you get a notice.</Empty>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-3">
            <Stat label="Waiting for your reply" value={waiting.length} hint={oldest ? `oldest sent ${ago(oldest, now)}` : "nothing is waiting"} icon="inbox" tone={waiting.length ? "warn" : "neutral"} />
            <Stat label="Replied" value={done.length} hint="recordings you have given feedback on" icon="check" />
            <Stat label="Students" value={new Set(rows.map((r) => r.student_id)).size} hint="who have sent a recording" icon="users" />
          </div>

          <div className="mt-6 space-y-6">
            <Panel title="Waiting for your reply" hint={waiting.length ? "Oldest first, so nobody is left waiting." : undefined}>
              {waiting.length === 0 ? (
                <p className="text-sm text-ink-soft">Everything has been answered.</p>
              ) : (
                <ul className="space-y-5 divide-y divide-line">
                  {waiting.map((r) => (
                    <li key={r.id} className="space-y-3 pt-5 first:pt-0">
                      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                        <p className="font-semibold">{r.student_name} <span className="font-normal text-ink-soft">&middot; {r.title}</span></p>
                        <p className="text-sm text-ink-soft">Sent {ago(r.created_at, now)} &middot; <span className="tabular-nums">{clock(r.seconds)}</span></p>
                      </div>
                      {player(r)}
                      {replyForm(r)}
                      {remove(r)}
                    </li>
                  ))}
                </ul>
              )}
            </Panel>

            {done.length > 0 && (
              <Panel title="Replied" hint="Newest first. Open one to change your reply." flush>
                <ul className="divide-y divide-line">
                  {done.map((r) => {
                    const rating = r.rating as HifzQuality | null;
                    return (
                      <li key={r.id} className="space-y-3 px-5 py-4">
                        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
                          <p className="font-semibold">{r.student_name} <span className="font-normal text-ink-soft">&middot; {r.title}</span></p>
                          <span className="flex items-center gap-2 text-sm text-ink-soft">
                            {rating && <Pill tone={TONE[rating]}>{QUALITY_LABEL[rating]}</Pill>}
                            Replied {ago(r.reviewed_at, now)}
                          </span>
                        </div>
                        {player(r)}
                        {r.feedback && <p className="whitespace-pre-line rounded-xl bg-paper-2 p-3 text-sm">{r.feedback}</p>}
                        <details className="rounded-xl border border-line p-3">
                          <summary className="cursor-pointer text-sm font-semibold text-primary">Change my reply</summary>
                          <div className="mt-3">{replyForm(r)}</div>
                        </details>
                        {remove(r)}
                      </li>
                    );
                  })}
                </ul>
              </Panel>
            )}
          </div>
        </>
      )}
    </Page>
  );
}
