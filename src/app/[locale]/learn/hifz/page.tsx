import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { href, isLocale } from "@/lib/i18n/config";
import { getT } from "@/lib/i18n/t";
import { requireUser } from "@/lib/auth/session";
import { EmptyState } from "@/components/ui";
import { HifzDiary } from "@/components/hifz-diary";
import { getMyHifz } from "@/modules/academy-platform/hifz";
import { currentTime, dayKey } from "@/modules/academy-platform/format";
import { getMyAcademies } from "@/modules/academy-platform/student";

export const dynamic = "force-dynamic";
export async function generateMetadata({ params }: PageProps<"/[locale]/learn/hifz">): Promise<Metadata> {
  const { locale } = await params;
  return { title: getT(isLocale(locale) ? locale : "en-pk")("My Hifz diary"), robots: { index: false, follow: false } };
}

export default async function MyHifzPage({ params }: PageProps<"/[locale]/learn/hifz">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = getT(locale);
  const { user } = await requireUser(locale);
  const academies = await getMyAcademies(user.id);
  const diaries = await Promise.all(academies.map(async (a) => ({ a, entries: await getMyHifz(a.id) })));
  const shown = diaries.filter((x) => x.entries.length > 0);
  const several = academies.length > 1;
  const today = dayKey(new Date(currentTime()).toISOString());

  return (
    <main>
      <section className="khatam page-hero text-white">
        <div className="mx-auto max-w-4xl px-5 py-10 sm:py-12">
          <p className="text-xs font-bold uppercase tracking-widest text-gold">{t("Learn")}</p>
          <h1 className="mt-1 text-3xl font-bold leading-tight sm:text-4xl">{t("My Hifz diary")}</h1>
          <p className="mt-2 max-w-2xl text-white/75">{t("What you recited in class: the new lesson, recent revision and older revision, as your teacher wrote it.")}</p>
        </div>
      </section>

      <div className="mx-auto max-w-4xl space-y-10 px-5 py-8 sm:py-10">
        <p className="text-sm"><Link className="text-ink-soft underline" href={href(locale, "/learn")}>{t("My learning")}</Link></p>

        {shown.length === 0 ? (
          <EmptyState title={t("No diary entries yet")}>{t("When your teacher writes your Hifz diary, it appears here.")}</EmptyState>
        ) : (
          shown.map(({ a, entries }) => (
            <section key={a.id} aria-labelledby={`hz-${a.id}`} className="space-y-4">
              <h2 id={`hz-${a.id}`} className={several ? "text-2xl font-bold" : "sr-only"}><bdi>{a.name}</bdi></h2>
              <HifzDiary entries={entries} t={t} locale={locale} today={today} />
            </section>
          ))
        )}
      </div>
    </main>
  );
}
