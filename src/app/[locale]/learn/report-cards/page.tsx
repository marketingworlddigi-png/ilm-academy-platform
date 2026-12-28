import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { href, isLocale } from "@/lib/i18n/config";
import { getT } from "@/lib/i18n/t";
import { requireUser } from "@/lib/auth/session";
import { EmptyState } from "@/components/ui";
import { ReportCardSheet } from "@/components/report-card-sheet";
import { getMyCards } from "@/modules/academy-platform/reports";
import { getMyAcademies } from "@/modules/academy-platform/student";

export const dynamic = "force-dynamic";
export async function generateMetadata({ params }: PageProps<"/[locale]/learn/report-cards">): Promise<Metadata> {
  const { locale } = await params;
  return { title: getT(isLocale(locale) ? locale : "en-pk")("My report cards"), robots: { index: false, follow: false } };
}

export default async function MyReportCardsPage({ params }: PageProps<"/[locale]/learn/report-cards">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = getT(locale);
  const { supabase, user } = await requireUser(locale);
  const academies = await getMyAcademies(user.id);
  const [cards, brands] = await Promise.all([
    Promise.all(academies.map(async (a) => ({ a, cards: await getMyCards(a.id) }))),
    academies.length ? supabase.from("academies").select("id, logo_url, brand_color").in("id", academies.map((a) => a.id)) : Promise.resolve({ data: [] }),
  ]);
  const brand = new Map((brands.data ?? []).map((b) => [String(b.id), b]));
  const shown = cards.filter((x) => x.cards.length > 0);
  const several = academies.length > 1;

  return (
    <main>
      <section className="khatam page-hero text-white">
        <div className="mx-auto max-w-4xl px-5 py-10 sm:py-12">
          <p className="text-xs font-bold uppercase tracking-widest text-gold">{t("Learn")}</p>
          <h1 className="mt-1 text-3xl font-bold leading-tight sm:text-4xl">{t("My report cards")}</h1>
          <p className="mt-2 max-w-2xl text-white/75">{t("Your results for each term, with your attendance and your teacher's remarks.")}</p>
        </div>
      </section>

      <div className="mx-auto max-w-4xl space-y-10 px-5 py-8 sm:py-10">
        <p className="text-sm"><Link className="text-ink-soft underline" href={href(locale, "/learn")}>{t("My learning")}</Link></p>

        {shown.length === 0 ? (
          <EmptyState title={t("No report cards yet")}>{t("When your academy publishes the results of a term, your report card appears here.")}</EmptyState>
        ) : (
          shown.map(({ a, cards: list }) => (
            <section key={a.id} aria-labelledby={`rc-${a.id}`} className="space-y-8">
              <h2 id={`rc-${a.id}`} className={several ? "text-2xl font-bold" : "sr-only"}><bdi>{a.name}</bdi></h2>
              {list.map((c) => (
                <div key={c.term_id}>
                  <div className="mb-3 flex justify-end">
                    <Link className="btn btn-ghost" href={href(locale, `/print/report-card/${c.term_id}/${c.student_id}`)} target="_blank">{t("Print or save as PDF")}</Link>
                  </div>
                  <ReportCardSheet card={c} t={t} locale={locale} brand={{ name: a.name, logo_url: brand.get(a.id)?.logo_url ?? null, brand_color: brand.get(a.id)?.brand_color ?? null }} compact />
                </div>
              ))}
            </section>
          ))
        )}
      </div>
    </main>
  );
}
