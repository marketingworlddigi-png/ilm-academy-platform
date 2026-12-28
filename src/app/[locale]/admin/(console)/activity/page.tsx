import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { href, isLocale } from "@/lib/i18n/config";
import { requireSuperAdmin } from "@/lib/auth/session";
import { ActivityFeed } from "@/components/dash/activity-feed";
import { FilterTabs } from "@/components/dash/filter-tabs";
import { Empty, Page, PageHead, Panel } from "@/components/dash/ui";
import { getActivity } from "@/modules/academy-platform/data";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Activity | Admin", robots: { index: false, follow: false } };

const KINDS = [
  { key: "all", label: "Everything" },
  { key: "academy", label: "Registrations" },
  { key: "joined", label: "New students" },
  { key: "enrolled", label: "Enrolments" },
  { key: "admission", label: "Applications" },
  { key: "course", label: "Courses" },
  { key: "certificate", label: "Certificates" },
  { key: "invoice", label: "Payments" },
];

export default async function ActivityAdmin({ params, searchParams }: PageProps<"/[locale]/admin/activity">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  await requireSuperAdmin(locale);
  const sp = await searchParams;
  const asked = typeof sp.kind === "string" ? sp.kind : "all";
  const kind = KINDS.some((k) => k.key === asked) ? asked : "all";
  // The most recent 200 events across every academy, narrowed here to one kind.
  const all = await getActivity(null, 200);
  const rows = (all ?? []).filter((r) => kind === "all" || r.kind === kind);
  const base = href(locale, "/admin/activity");

  return (
    <Page narrow>
      <PageHead kicker="Academies business" title="Activity" intro="What is happening across every academy: registrations, students joining, enrolments, applications, certificates and payments. The latest 200 events." />
      <FilterTabs label="Filter activity" active={kind} tabs={KINDS.map((k) => ({ key: k.key, label: k.label, href: `${base}?kind=${k.key}` }))} />
      <Panel>
        {all === null
          ? <Empty icon="alert" title="Activity is not available yet">It needs the academy-platform database update (migration 25).</Empty>
          : rows.length
            ? <ActivityFeed rows={rows} showAcademy />
            : <Empty icon="activity" title="Nothing of this kind yet">Events appear here as they happen.</Empty>}
      </Panel>
    </Page>
  );
}
