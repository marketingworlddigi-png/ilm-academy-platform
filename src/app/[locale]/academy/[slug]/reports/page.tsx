import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { href, isLocale } from "@/lib/i18n/config";
import { Flash, flashFrom } from "@/components/admin/ui";
import { Icon } from "@/components/dash/icons";
import { Empty, Page, PageHead, Panel, Pill } from "@/components/dash/ui";
import { requireScope } from "@/modules/academy-platform/data";
import { TERM_LABEL, TERM_TONE, getTerms } from "@/modules/academy-platform/reports";
import { fmtDay } from "@/modules/academy-platform/format";
import { TermForm } from "./term-form";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Report cards", robots: { index: false, follow: false } };

export default async function ReportsPage({ params, searchParams }: PageProps<"/[locale]/academy/[slug]/reports">) {
  const { locale, slug } = await params;
  if (!isLocale(locale)) notFound();
  const { academy, migrated } = await requireScope(locale, slug, "classes");
  const { error, notice } = flashFrom(await searchParams);
  const terms = migrated ? await getTerms(academy.id) : null;

  if (!terms) {
    return (
      <Page>
        <PageHead kicker="Report cards" title="Terms and results" />
        <Empty icon="alert" title="Report cards need the latest database update">Once it is applied, you can set up a term, enter each student&rsquo;s marks and publish report cards here.</Empty>
      </Page>
    );
  }

  return (
    <Page>
      <PageHead kicker="Report cards" title="Terms and results"
        intro="Set up a term, add its tests, enter every student's marks, then publish. Students see their own report card on their dashboard, and you can print it for parents." />
      <Flash error={error} notice={notice} />

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <Panel title="Your terms" flush>
          {terms.length === 0 ? (
            <div className="px-5 pb-5"><Empty icon="award" title="No terms yet">Create your first term on the right, for example &ldquo;Term 1 2026&rdquo;.</Empty></div>
          ) : (
            <ul className="divide-y divide-line">
              {terms.map((t) => (
                <li key={t.id}>
                  <Link href={href(locale, `/academy/${academy.slug}/reports/${t.id}`)} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-3.5 hover:bg-paper-2">
                    <span className="min-w-0 flex-1 basis-48">
                      <span className="block truncate font-semibold">{t.title}</span>
                      <span className="block truncate text-[0.82rem] text-ink-soft">{fmtDay(t.starts_on)} to {fmtDay(t.ends_on)} · pass mark {t.pass_percent}%</span>
                    </span>
                    <span className="text-[0.85rem] text-ink-soft">{t.tests} test{t.tests === 1 ? "" : "s"}</span>
                    <Pill tone={TERM_TONE[t.status]}>{TERM_LABEL[t.status]}</Pill>
                    <Icon name="arrow" className="h-4 w-4 text-ink-soft rtl:rotate-180" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel title="New term" hint="A term covers a stretch of time, such as a school term, a quarter or an exam session.">
          <TermForm locale={locale} academyId={academy.id} />
        </Panel>
      </div>
    </Page>
  );
}
