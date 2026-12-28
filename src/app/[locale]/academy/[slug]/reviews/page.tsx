import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isLocale } from "@/lib/i18n/config";
import { Flash, flashFrom } from "@/components/admin/ui";
import { Empty, Page, PageHead, Panel, Pill, Stat } from "@/components/dash/ui";
import { Stars } from "@/components/academy/stars";
import { requireAcademyAccess } from "@/modules/academy-platform/data";
import { getReviewInbox } from "@/modules/academy-platform/engagement";
import { averageText, REVIEW_REPLY_MAX, type ReviewRow } from "@/modules/academy-platform/engagement-labels";
import { ago, currentTime, fmtDay } from "@/modules/academy-platform/format";
import { replyToReview, setReviewHidden } from "../../../academy-engagement-actions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Reviews", robots: { index: false, follow: false } };

export default async function ReviewsPage({ params, searchParams }: PageProps<"/[locale]/academy/[slug]/reviews">) {
  const { locale, slug } = await params;
  if (!isLocale(locale)) notFound();
  // Reviews speak for the whole academy, so only the owner and full administrators manage them.
  const { academy, migrated, access } = await requireAcademyAccess(locale, slug);
  if (!access.full) notFound();
  const { error, notice } = flashFrom(await searchParams);

  const rows = migrated ? await getReviewInbox(academy.id) : null;
  if (!rows) {
    return (
      <Page>
        <PageHead kicker="Reviews" title="Student reviews" />
        <Empty icon="alert" title="Reviews need the latest database update">Once it is applied, students can review your academy after their first week and the reviews appear here.</Empty>
      </Page>
    );
  }

  const now = currentTime();
  const shown = rows.filter((r) => !r.hidden);
  const hiddenRows = rows.filter((r) => r.hidden);
  const average = shown.length ? shown.reduce((sum, r) => sum + r.rating, 0) / shown.length : null;
  const unanswered = shown.filter((r) => !r.reply).length;
  const fields = (id: string) => (
    <>
      <input type="hidden" name="locale" value={locale} /><input type="hidden" name="academy_id" value={academy.id} /><input type="hidden" name="id" value={id} />
    </>
  );

  const card = (r: ReviewRow) => (
    <li key={r.id} className="space-y-3 px-5 py-5">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <Stars value={r.rating} label={`${r.rating} out of 5 stars`} className="size-5" />
        <p className="text-sm text-ink-soft"><span className="font-semibold text-ink">{r.student_name}</span> &middot; {ago(r.created_at, now)}{r.updated_at !== r.created_at && " (edited)"}</p>
        {r.hidden && <Pill tone="bad">Hidden from your page</Pill>}
      </div>
      <p className="whitespace-pre-line leading-relaxed">{r.body}</p>
      {r.hidden && r.hidden_reason && <p className="rounded-xl bg-paper-2 p-3 text-sm"><span className="font-semibold">Why it is hidden (the student can read this):</span> {r.hidden_reason}</p>}

      <form action={replyToReview} className="space-y-2">
        {fields(r.id)}
        <label className="label" htmlFor={`rv-reply-${r.id}`}>{r.reply ? `Your reply (sent ${fmtDay(r.replied_at)})` : "Reply to this review (optional)"}</label>
        <textarea className="field min-h-20" id={`rv-reply-${r.id}`} name="reply" maxLength={REVIEW_REPLY_MAX} defaultValue={r.reply ?? ""}
          placeholder="For example: Thank you. We are glad your recitation is improving." />
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <button className="btn btn-primary" type="submit">{r.reply ? "Save reply" : "Send reply"}</button>
          {r.reply && <span className="text-sm text-ink-soft">Empty the box and save to remove your reply.</span>}
        </div>
      </form>

      {r.hidden ? (
        <form action={setReviewHidden}>
          {fields(r.id)}<input type="hidden" name="hidden" value="0" />
          <button type="submit" className="text-sm font-semibold text-primary underline underline-offset-2">Show it on my page again</button>
        </form>
      ) : (
        <details className="rounded-xl border border-line p-3">
          <summary className="cursor-pointer text-sm font-semibold text-danger">Hide this review</summary>
          <form action={setReviewHidden} className="mt-3 space-y-2">
            {fields(r.id)}<input type="hidden" name="hidden" value="1" />
            <label className="label" htmlFor={`rv-why-${r.id}`}>Why are you hiding it? The student will be able to read this.</label>
            <input className="field" id={`rv-why-${r.id}`} name="reason" required minLength={5} maxLength={200} placeholder="For example: It includes a phone number" />
            <p className="text-sm text-ink-soft">Only hide reviews that break your rules, such as personal details or abuse. Hiding a review because it is critical is not fair to your students.</p>
            <button className="btn btn-ghost" type="submit">Hide this review</button>
          </form>
        </details>
      )}
    </li>
  );

  return (
    <Page>
      <PageHead kicker="Reviews" title="Student reviews"
        intro="Students of your academy can leave one review each after their first week. Reviews you leave showing appear on your public page with your reply. You can reply to every review." />
      <Flash error={error} notice={notice} />

      {rows.length === 0 ? (
        <Empty icon="star" title="No reviews yet">A student can write a review once they have been with you for a week. They find it under My learning.</Empty>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-3">
            <Stat label="Average rating" value={average === null ? "-" : `${averageText(Math.round(average * 10) / 10)} / 5`} hint={`from ${shown.length} ${shown.length === 1 ? "review" : "reviews"} showing on your page`} icon="star" />
            <Stat label="Without a reply" value={unanswered} hint="reviews you have not answered yet" icon="inbox" tone={unanswered ? "warn" : "neutral"} />
            <Stat label="Hidden" value={hiddenRows.length} hint="not counted and not shown to visitors" icon="alert" tone={hiddenRows.length ? "warn" : "neutral"} />
          </div>

          <div className="mt-6 space-y-6">
            <Panel title="Showing on your page" hint="Newest first." flush>
              {shown.length === 0
                ? <p className="px-5 py-4 text-sm text-ink-soft">No review is showing right now.</p>
                : <ul className="divide-y divide-line">{shown.map(card)}</ul>}
            </Panel>
            {hiddenRows.length > 0 && (
              <Panel title="Hidden reviews" hint="Visitors cannot see these. The student can see your reason." flush>
                <ul className="divide-y divide-line">{hiddenRows.map(card)}</ul>
              </Panel>
            )}
          </div>
        </>
      )}
    </Page>
  );
}
