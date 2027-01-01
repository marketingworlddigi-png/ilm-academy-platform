import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { href, isLocale } from "@/lib/i18n/config";
import { getT } from "@/lib/i18n/t";
import { Flash, flashFrom } from "@/components/admin/ui";
import { Icon } from "@/components/dash/icons";
import { ReportCardSheet } from "@/components/report-card-sheet";
import { Page, PageHead, Panel, Pill } from "@/components/dash/ui";
import { requireScope } from "@/modules/academy-platform/data";
import { getStaffCard, getTerm } from "@/modules/academy-platform/reports";
import { CONDUCT_LABEL } from "@/modules/academy-platform/reports";
import { idSchema } from "@/modules/catalog/schemas";
import { saveRemark } from "../../../../../../academy-reports-actions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Report card", robots: { index: false, follow: false } };

export default async function StudentCardPage({ params, searchParams }: PageProps<"/[locale]/academy/[slug]/reports/[term]/student/[student]">) {
  const { locale, slug, term: termId, student } = await params;
  if (!isLocale(locale)) notFound();
  const { academy, migrated } = await requireScope(locale, slug, "classes");
  if (!migrated || !idSchema.safeParse(student).success) notFound();
  const { error, notice } = flashFrom(await searchParams);
  const term = await getTerm(academy.id, termId);
  const card = term ? await getStaffCard(term.id, student) : null;
  if (!term || !card) notFound();
  const back = href(locale, `/academy/${academy.slug}/reports/${term.id}`);

  return (
    <Page>
      <PageHead kicker={term.title} title={card.student_name}
        intro={<>This is exactly what the student sees once the term is published. <span className="ms-1 align-middle"><Pill tone={term.status === "published" ? "ok" : "neutral"}>{term.status === "published" ? "Published" : "Draft"}</Pill></span></>}
        actions={
          <>
            <Link className="btn btn-ghost" href={back}><Icon name="arrow" className="h-4 w-4 rotate-180 rtl:rotate-0" /> Back to term</Link>
            <Link className="btn btn-primary" href={href(locale, `/print/report-card/${term.id}/${card.student_id}`)} target="_blank">Print or save as PDF</Link>
          </>
        } />
      <Flash error={error} notice={notice} />

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <ReportCardSheet card={card} t={getT(locale)} locale={locale} brand={{ name: academy.name, logo_url: academy.logo_url, brand_color: academy.brand_color }} compact />
        <div className="space-y-6">
          <Panel title="Teacher's remark" hint="Shown on the card under the marks. Keep it short and kind.">
            <form action={saveRemark} className="space-y-3">
              <input type="hidden" name="locale" value={locale} /><input type="hidden" name="term_id" value={term.id} /><input type="hidden" name="student_id" value={card.student_id} />
              <div>
                <label className="label" htmlFor="conduct">Conduct</label>
                <select className="field" id="conduct" name="conduct" defaultValue={card.conduct ?? ""}>
                  <option value="">Not graded</option>
                  {Object.entries(CONDUCT_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
              </div>
              <div>
                <label className="label" htmlFor="remark">Remark</label>
                <textarea className="field" id="remark" name="remark" rows={5} maxLength={500} defaultValue={card.remark ?? ""} placeholder="Works hard and has memorised the full juz. Needs to revise Tajweed rules." />
                <p className="mt-1 text-[0.84rem] text-ink-soft">Up to 500 characters. Leave both empty to remove the remark.</p>
              </div>
              <button className="btn btn-primary" type="submit">Save remark</button>
            </form>
          </Panel>
        </div>
      </div>
    </Page>
  );
}
