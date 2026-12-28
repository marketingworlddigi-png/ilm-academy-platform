import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { href, isLocale } from "@/lib/i18n/config";
import { getT } from "@/lib/i18n/t";
import { fmtDate } from "@/lib/i18n/format";
import { requireUser } from "@/lib/auth/session";
import { Badge, Card, EmptyState } from "@/components/ui";
import { Flash, flashFrom } from "@/components/admin/ui";
import { Stars } from "@/components/academy/stars";
import { getMyReviewState } from "@/modules/academy-platform/engagement";
import { REVIEW_BODY_MAX, REVIEW_BODY_MIN, STAR_VALUES } from "@/modules/academy-platform/engagement-labels";
import { getMyAcademies } from "@/modules/academy-platform/student";
import { deleteMyReviewAction, saveMyReview } from "../../student-review-actions";

export const dynamic = "force-dynamic";
export async function generateMetadata({ params }: PageProps<"/[locale]/learn/review">): Promise<Metadata> {
  const { locale } = await params;
  return { title: getT(isLocale(locale) ? locale : "en-pk")("Review my academy"), robots: { index: false, follow: false } };
}

const TZ = "Asia/Karachi";

export default async function MyReviewPage({ params, searchParams }: PageProps<"/[locale]/learn/review">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = getT(locale);
  const { user } = await requireUser(locale);
  const { error, notice } = flashFrom(await searchParams);
  const day = (iso: string) => fmtDate(locale, iso, "short", TZ);

  const academies = await getMyAcademies(user.id);
  const loaded = await Promise.all(academies.map(async (a) => ({ a, got: await getMyReviewState(a.id) })));
  // A null answer means the database update has not been applied; an inner null means this student cannot review that academy.
  const ready = loaded.flatMap((x) => (x.got?.state ? [{ a: x.a, state: x.got.state }] : []));
  const several = ready.length > 1;

  return (
    <main>
      <section className="khatam page-hero text-white">
        <div className="mx-auto max-w-4xl px-5 py-10 sm:py-12">
          <p className="text-xs font-bold uppercase tracking-widest text-gold">{t("Learn")}</p>
          <h1 className="mt-1 text-3xl font-bold leading-tight sm:text-4xl">{t("Review my academy")}</h1>
          <p className="mt-2 max-w-2xl text-white/75">{t("Tell other families what studying here is like. You can write one review for each academy and change it whenever you like.")}</p>
        </div>
      </section>

      <div className="mx-auto max-w-4xl space-y-10 px-5 py-8 sm:py-10">
        <p className="text-sm"><Link className="text-ink-soft underline" href={href(locale, "/learn")}>{t("My learning")}</Link></p>
        <Flash error={error} notice={notice} t={t} />

        {academies.length === 0 ? (
          <EmptyState title={t("You have not joined an academy yet")}>{t("Once you have been at an academy for a week, you can review it here.")}</EmptyState>
        ) : ready.length === 0 ? (
          <EmptyState title={t("Reviews are not ready yet")}>{t("The platform is being updated. Please check back soon.")}</EmptyState>
        ) : (
          ready.map(({ a, state }) => {
            const review = state.review;
            return (
              <section key={a.id} aria-labelledby={`rv-${a.id}`} className="space-y-5">
                <h2 id={`rv-${a.id}`} className="text-2xl font-bold"><bdi>{a.name}</bdi></h2>

                {review && (
                  <Card className="space-y-3 p-4 sm:p-5">
                    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
                      <div className="flex flex-wrap items-center gap-3">
                        <Stars value={review.rating} label={t("{n} out of 5 stars", { n: review.rating })} className="size-5" />
                        <p className="text-sm text-ink-soft">{t("Written {date}", { date: day(review.created_at) })}</p>
                      </div>
                      {review.hidden ? <Badge tone="danger">{t("Hidden by the academy")}</Badge> : <Badge tone="green">{t("Showing on the academy's page")}</Badge>}
                    </div>
                    <p className="whitespace-pre-line leading-relaxed"><bdi>{review.body}</bdi></p>
                    {review.hidden && (
                      <div className="rounded-xl bg-paper-2 p-3 text-sm">
                        <p className="font-semibold">{t("The academy has hidden your review from its public page.")}</p>
                        {review.hidden_reason && <p className="mt-1"><bdi>{t("Reason given: {reason}", { reason: review.hidden_reason })}</bdi></p>}
                        <p className="mt-1 text-ink-soft">{t("You can change your review below. It stays hidden until the academy shows it again.")}</p>
                      </div>
                    )}
                    {review.reply && (
                      <div className="border-s-2 border-primary ps-4 text-sm">
                        <p className="font-semibold text-primary">{t("Reply from the academy")}</p>
                        <p className="mt-1 whitespace-pre-line text-ink-soft"><bdi>{review.reply}</bdi></p>
                      </div>
                    )}
                  </Card>
                )}

                {!state.eligible && !review ? (
                  <Card className="p-4 text-sm sm:p-5">
                    <p className="font-semibold">{t("You can write a review after your first week at this academy.")}</p>
                    <p className="mt-1 text-ink-soft">{t("You can start on {date}.", { date: day(state.eligible_from) })}</p>
                  </Card>
                ) : (
                  <Card className="p-4 sm:p-5">
                    <h3 className="mb-3 text-sm font-bold uppercase tracking-wider text-primary">{review ? t("Change my review") : t("Write my review")}</h3>
                    <form action={saveMyReview} className="space-y-4">
                      <input type="hidden" name="locale" value={locale} />
                      <input type="hidden" name="academy_id" value={a.id} />
                      <fieldset>
                        <legend className="label">{t("Your rating")}</legend>
                        <div className="mt-1 flex flex-wrap gap-2">
                          {STAR_VALUES.slice().reverse().map((n) => (
                            <label key={n} className="has-[:checked]:border-primary has-[:checked]:bg-primary has-[:checked]:text-white has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-primary inline-flex min-h-11 cursor-pointer items-center rounded-lg border border-line bg-white px-4 text-sm font-semibold">
                              <input type="radio" name="rating" value={n} required defaultChecked={review?.rating === n} className="sr-only" />
                              {t.n(n, "{n} star", "{n} stars")}
                            </label>
                          ))}
                        </div>
                      </fieldset>
                      <div>
                        <label className="label" htmlFor={`rv-body-${a.id}`}>{t("What was it like?")}</label>
                        <textarea className="field min-h-32" id={`rv-body-${a.id}`} name="body" required minLength={REVIEW_BODY_MIN} maxLength={REVIEW_BODY_MAX} defaultValue={review?.body ?? ""} />
                        <p className="mt-1 text-sm text-ink-soft">{t("Write 10 to 600 characters. Only your first name is shown with your review. Please do not write phone numbers or links.")}</p>
                      </div>
                      <button className="btn btn-primary" type="submit">{review ? t("Save changes") : t("Save my review")}</button>
                    </form>
                    {review && (
                      <form action={deleteMyReviewAction} className="mt-4">
                        <input type="hidden" name="locale" value={locale} />
                        <input type="hidden" name="academy_id" value={a.id} />
                        <button type="submit" className="text-sm font-semibold text-danger underline underline-offset-2">{t("Delete my review")}</button>
                      </form>
                    )}
                  </Card>
                )}
                {several && <hr className="border-line" />}
              </section>
            );
          })
        )}
      </div>
    </main>
  );
}
