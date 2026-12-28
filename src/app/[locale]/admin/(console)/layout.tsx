import { notFound } from "next/navigation";
import { href, isLocale } from "@/lib/i18n/config";
import { requireSuperAdmin } from "@/lib/auth/session";
import { DashShell } from "@/components/dash/shell";
import { mainNav } from "@/modules/academy-platform/nav";
import { getPlatformHouse, getPlatformOverview } from "@/modules/academy-platform/data";
import { isAcademyMode } from "@/lib/site-mode";

// The frame around every page of the main dashboard (everything under /admin except the chooser at /admin itself, which has its own frame).
// Pages re-check access themselves: layouts are not re-run on client navigation.
export default async function AdminLayout({ children, params }: LayoutProps<"/[locale]/admin">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const { user } = await requireSuperAdmin(locale);
  const [overview, house] = await Promise.all([getPlatformOverview(), getPlatformHouse()]);
  const p = (path: string) => href(locale, path);
  const nav = mainNav({
    house, academyMode: isAcademyMode(), path: p,
    counts: { academiesPending: overview?.academies.pending, billingAwaiting: overview?.billing.awaiting_review },
  });
  return (
    // On the academy's own site the platform is run by Al Hikma, so the header says so. The marketplace keeps its old name.
    <DashShell locale={locale} title={isAcademyMode() ? "Al Hikma Main" : "Ilm Academy"} kicker="Main dashboard" mark={isAcademyMode() ? "AH" : "IA"} nav={nav} navLabel="Main dashboard"
      viewHref={href(locale)} viewLabel="View the website" switchHref={p("/admin")} switchLabel="Switch dashboard" who={user.email}>
      {children}
    </DashShell>
  );
}
