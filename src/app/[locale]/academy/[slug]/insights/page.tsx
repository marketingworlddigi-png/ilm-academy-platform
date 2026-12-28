import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { href, isLocale } from "@/lib/i18n/config";
import { Empty, Page } from "@/components/dash/ui";
import { requireAcademyAccess } from "@/modules/academy-platform/data";
import { getInsights } from "@/modules/academy-platform/insights";
import { InsightsHead, InsightsView } from "./insights-view";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Insights", robots: { index: false, follow: false } };

export default async function InsightsPage({ params }: PageProps<"/[locale]/academy/[slug]/insights">) {
  const { locale, slug } = await params;
  if (!isLocale(locale)) notFound();
  // The figures cover every area and name students, so only the owner and full administrators see them.
  const { academy, migrated, access } = await requireAcademyAccess(locale, slug);
  if (!access.full) notFound();
  const p = (path: string) => href(locale, `/academy/${academy.slug}${path}`);

  const ins = migrated ? await getInsights(academy.id) : null;
  if (!ins) {
    return (
      <Page>
        <InsightsHead />
        <Empty icon="alert" title="Insights need the latest database update">Once it is applied, this page fills in from the classes, applications and fees you already keep.</Empty>
      </Page>
    );
  }
  return <InsightsView ins={ins} p={p} />;
}
