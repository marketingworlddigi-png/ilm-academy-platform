import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { href, isLocale } from "@/lib/i18n/config";
import { getT, type Tr } from "@/lib/i18n/t";
import { fmtDate } from "@/lib/i18n/format";
import { requireUser } from "@/lib/auth/session";
import { Badge, Card, EmptyState } from "@/components/ui";
import { Flash, flashFrom } from "@/components/admin/ui";
import { RecitationRecorder, type RecorderLabels } from "@/components/recitation-recorder";
import { getMyRecitations, recitationUrls } from "@/modules/academy-platform/recitation";
import { clock } from "@/modules/academy-platform/recitation-labels";
import { QUALITY_BADGE, QUALITY_MSG, type HifzQuality } from "@/modules/academy-platform/hifz-labels";
import { getMyAcademies } from "@/modules/academy-platform/student";
import { deleteMyRecitation, submitRecitation } from "../../student-recitation-actions";

export const dynamic = "force-dynamic";
export async function generateMetadata({ params }: PageProps<"/[locale]/learn/recitations">): Promise<Metadata> {
  const { locale } = await params;
  return { title: getT(isLocale(locale) ? locale : "en-pk")("My recitations"), robots: { index: false, follow: false } };
}

const TZ = "Asia/Karachi";

// Strings the recorder needs, translated here because client code never loads the dictionary.
const labelsFor = (t: Tr): RecorderLabels => ({
  title: t("What are you reciting?"),
  titleHelp: t("For example: Surah Al-Mulk, ayah 1 to 10"),
  start: t("Start recording"),
  stop: t("Stop recording"),
  again: t("Record again"),
  send: t("Send to my teacher"),
  sending: t("Sending..."),
  listen: t("Listen before you send"),
  recording: t("Recording"),
  maxHelp: t("You can record up to 10 minutes. Your browser will ask to use the microphone."),
  micDenied: t("Your browser could not use the microphone. Allow it in the address bar settings, then try again."),
  unsupported: t("This browser cannot record audio. Try an up to date Chrome, Edge, Firefox or Safari."),
  recordFirst: t("Record your recitation first"),
  needTitle: t("Write what you are reciting, for example Surah Al-Mulk, ayah 1 to 10 (up to 120 characters)"),
  tooLarge: t("The recording is too large. Keep it under 8 MB."),
  badType: t("This browser recorded in a format we cannot accept. Try another browser."),
  uploadFailed: t("Upload failed. Check your connection and try again."),
});

export default async function MyRecitationsPage({ params, searchParams }: PageProps<"/[locale]/learn/recitations">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = getT(locale);
  const { user } = await requireUser(locale);
  const { error, notice } = flashFrom(await searchParams);
  const day = (iso: string) => fmtDate(locale, iso, "short", TZ);

  const academies = await getMyAcademies(user.id);
  const loaded = await Promise.all(academies.map(async (a) => ({ a, rows: await getMyRecitations(a.id) })));
  // A null list means the database update has not been applied; such an academy is left out rather than shown a broken form.
  const ready = loaded.flatMap((x) => (x.rows === null ? [] : [{ a: x.a, rows: x.rows }]));
  const urls = await recitationUrls(ready.flatMap((x) => x.rows.map((r) => r.audio_path)));
  const several = ready.length > 1;
  const labels = labelsFor(t);

  return (
    <main>
      <section className="khatam page-hero text-white">
        <div className="mx-auto max-w-4xl px-5 py-10 sm:py-12">
          <p className="text-xs font-bold uppercase tracking-widest text-gold">{t("Learn")}</p>
          <h1 className="mt-1 text-3xl font-bold leading-tight sm:text-4xl">{t("My recitations")}</h1>
          <p className="mt-2 max-w-2xl text-white/75">{t("Record yourself reciting and send it to your teacher. Your teacher listens and replies with feedback.")}</p>
        </div>
      </section>

      <div className="mx-auto max-w-4xl space-y-10 px-5 py-8 sm:py-10">
        <p className="text-sm"><Link className="text-ink-soft underline" href={href(locale, "/learn")}>{t("My learning")}</Link></p>
        <Flash error={error} notice={notice} t={t} />

        {academies.length === 0 ? (
          <EmptyState title={t("You have not joined an academy yet")}>{t("Once you join an academy, you can send recitations to your teacher here.")}</EmptyState>
        ) : ready.length === 0 ? (
          <EmptyState title={t("Recitation is not ready yet")}>{t("The platform is being updated. Please check back soon.")}</EmptyState>
        ) : (
          ready.map(({ a, rows }) => (
            <section key={a.id} aria-labelledby={`rc-${a.id}`} className="space-y-6">
              <h2 id={`rc-${a.id}`} className={several ? "text-2xl font-bold" : "sr-only"}><bdi>{a.name}</bdi></h2>

              <Card className="p-4 sm:p-5">
                <h3 className="mb-3 text-sm font-bold uppercase tracking-wider text-primary">{t("Send a recitation")}</h3>
                {/* A new key after a successful send clears the recorder; after an error the key is unchanged, so the recording is kept. */}
                <RecitationRecorder key={`${a.id}:${notice ?? ""}`} academyId={a.id} userId={user.id} locale={locale} action={submitRecitation} labels={labels} />
              </Card>

              <div>
                <h3 className="mb-2 text-sm font-bold uppercase tracking-wider text-ink-soft">{t("Your recitations")}</h3>
                {rows.length === 0 ? (
                  <EmptyState title={t("No recitations yet")}>{t("Record your first recitation above. Your teacher's reply will appear here.")}</EmptyState>
                ) : (
                  <Card className="overflow-hidden">
                    <ul className="divide-y divide-line">
                      {rows.map((r) => {
                        const rating = r.rating as HifzQuality | null;
                        const url = urls[r.audio_path];
                        return (
                          <li key={r.id} className="space-y-3 p-4 sm:p-5">
                            <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
                              <div className="min-w-0">
                                <p className="font-semibold"><bdi>{r.title}</bdi></p>
                                <p className="text-sm text-ink-soft">
                                  {t("Sent {date}", { date: day(r.created_at) })} &middot; <span className="tabular-nums" dir="ltr">{clock(r.seconds)}</span>
                                </p>
                              </div>
                              {r.status === "reviewed" && rating
                                ? <Badge tone={QUALITY_BADGE[rating]}>{t(QUALITY_MSG[rating])}</Badge>
                                : <Badge tone="gold">{t("Waiting for your teacher")}</Badge>}
                            </div>

                            {url && <audio controls preload="none" src={url} className="w-full" aria-label={t("Recording: {title}", { title: r.title })} />}

                            {r.status === "reviewed" && (
                              <div className="rounded-xl bg-paper-2 p-3 text-sm">
                                <p className="font-semibold">
                                  {t("Your teacher's feedback")}
                                  {r.reviewed_at && <span className="font-normal text-ink-soft"> &middot; {t("Replied {date}", { date: day(r.reviewed_at) })}</span>}
                                </p>
                                {r.feedback && <p className="mt-1 whitespace-pre-line"><bdi>{r.feedback}</bdi></p>}
                              </div>
                            )}

                            <form action={deleteMyRecitation}>
                              <input type="hidden" name="locale" value={locale} />
                              <input type="hidden" name="id" value={r.id} />
                              <button type="submit" className="text-sm font-semibold text-danger underline underline-offset-2">{t("Delete")}</button>
                            </form>
                          </li>
                        );
                      })}
                    </ul>
                  </Card>
                )}
              </div>
            </section>
          ))
        )}
      </div>
    </main>
  );
}
