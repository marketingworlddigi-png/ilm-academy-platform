import { notFound } from "next/navigation";
import { href, isLocale } from "@/lib/i18n/config";
import { DashShell } from "@/components/dash/shell";
import { call, can, isHouseAcademy, requireAcademyAccess, getBilling, getOverview } from "@/modules/academy-platform/data";
import { academyNav } from "@/modules/academy-platform/nav";
import { getEnquiryInbox } from "@/modules/academy-platform/engagement";
import { getFeeSummary } from "@/modules/academy-platform/fees";
import { academyPageHref } from "@/modules/academy-platform/site-courses";
import { initials } from "@/modules/academy-platform/format";
import { getUnreadCount } from "@/modules/notifications/data";
import { StatusBanner } from "./status-banner";

// The frame around every page of an academy's dashboard. Pages re-check access themselves: layouts are not re-run on client navigation.
export default async function AcademyDashboardLayout({ children, params }: LayoutProps<"/[locale]/academy/[slug]">) {
  const { locale, slug } = await params;
  if (!isLocale(locale)) notFound();
  const { academy, user, migrated, access } = await requireAcademyAccess(locale, slug);
  // The owner and full administrators see everything. A helper (an accountant, an admissions assistant) sees only the pages their role covers.
  const house = isHouseAcademy(academy.slug);
  const [overview, billing, fees, unread, requests] = migrated
    ? await Promise.all([
      access.full ? getOverview(academy.id) : null, access.full ? getBilling(academy.id) : null, can(access, "fees") ? getFeeSummary(academy.id) : null,
      getUnreadCount(academy.id),
      // On the academy's own website the free-trial and enrollment forms land in this inbox, so its waiting count goes on the menu.
      house && can(access, "admissions") ? getEnquiryInbox(academy.id) : null,
    ])
    : [null, null, null, 0, null];
  const requestsWaiting = requests ? requests.filter((r) => r.status === "new").length : undefined;
  // The platform owner opens this dashboard from the chooser at /admin, so the side menu offers the way back to it. Everyone else never sees it.
  const isPlatformOwner = house ? (await call<boolean>("is_super_admin", {})) === true : false;
  const p = (path: string) => href(locale, `/academy/${academy.slug}${path}`);
  const nav = academyNav({
    access, house, path: p,
    counts: {
      admissionsNew: overview?.admissions_new, requestsWaiting, feesPending: fees?.pending_count,
      courseWork: (overview?.submissions_waiting ?? 0) + (overview?.questions_waiting ?? 0), unread,
    },
  });
  return (
    <DashShell locale={locale} title={academy.name} kicker="Academy dashboard" logoUrl={academy.logo_url} mark={initials(academy.name)}
      nav={nav} navLabel="Academy dashboard" viewHref={academyPageHref(locale, academy.slug, house) ?? undefined} viewLabel="View your public page"
      switchHref={isPlatformOwner ? href(locale, "/admin") : undefined} switchLabel="Switch dashboard" who={user.email}>
      <StatusBanner locale={locale} academy={academy} billing={billing} migrated={migrated} />
      {children}
    </DashShell>
  );
}
