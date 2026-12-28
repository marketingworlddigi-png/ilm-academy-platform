import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isLocale } from "@/lib/i18n/config";
import { getT } from "@/lib/i18n/t";
import { requireUser } from "@/lib/auth/session";
import { idSchema } from "@/modules/catalog/schemas";
import { PrintButton } from "@/components/print-button";
import { ReportCardSheet } from "@/components/report-card-sheet";
import { getMyAcademies } from "@/modules/academy-platform/student";
import { getMyCards, getStaffCard } from "@/modules/academy-platform/reports";
import { getChildCards, getMyChildren } from "@/modules/academy-platform/parents";
import type { ReportCard } from "@/modules/academy-platform/report-types";

export const dynamic = "force-dynamic";
export async function generateMetadata({ params }: PageProps<"/[locale]/print/report-card/[term]/[student]">): Promise<Metadata> {
  const { locale } = await params;
  return { title: getT(isLocale(locale) ? locale : "en-pk")("Report card"), robots: { index: false, follow: false } };
}

/**
 * One report card on its own page, to print or save as a PDF. It opens for the student it belongs to (once the term is published) and for the
 * academy's staff who may run report cards (any student, any state), and for a parent linked to that student. Anyone else gets a 404.
 */
export default async function PrintReportCardPage({ params }: PageProps<"/[locale]/print/report-card/[term]/[student]">) {
  const { locale, term, student } = await params;
  if (!isLocale(locale)) notFound();
  const termId = idSchema.safeParse(term), studentId = idSchema.safeParse(student);
  if (!termId.success || !studentId.success) notFound();
  const t = getT(locale);
  const { supabase, user } = await requireUser(locale);

  let card: ReportCard | null = null;
  if (user.id === studentId.data) {
    for (const a of await getMyAcademies(user.id)) {
      card = (await getMyCards(a.id)).find((c) => c.term_id === termId.data) ?? null;
      if (card) break;
    }
  }
  card ??= await getStaffCard(termId.data, studentId.data);
  if (!card) {
    // A linked parent may print a published card for their child, as long as the academy's plan still includes the parent view.
    for (const k of ((await getMyChildren()) ?? []).filter((c) => c.student_id === studentId.data && c.available)) {
      card = (await getChildCards(k.link_id)).find((c) => c.term_id === termId.data) ?? null;
      if (card) break;
    }
  }
  if (!card) notFound();

  const { data: brand } = await supabase.from("academies").select("name, logo_url, brand_color").eq("id", card.academy_id).maybeSingle();

  return (
    <main className="min-h-screen bg-paper-2 px-4 py-8 print:bg-white print:p-0">
      <div className="mx-auto mb-4 flex max-w-3xl justify-end print:hidden">
        <PrintButton label={t("Print or save as PDF")} />
      </div>
      <div className="mx-auto max-w-3xl print:max-w-none">
        <ReportCardSheet card={card} t={t} locale={locale} brand={{ name: brand?.name ?? "", logo_url: brand?.logo_url ?? null, brand_color: brand?.brand_color ?? null }} />
      </div>
    </main>
  );
}
