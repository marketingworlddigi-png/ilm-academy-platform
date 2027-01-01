import { notFound } from "next/navigation";
import { href, isLocale } from "@/lib/i18n/config";
import { getSessionUser } from "@/lib/auth/session";
import { areasFor, loadRoles } from "@/lib/auth/areas";
import { isAcademyMode } from "@/lib/site-mode";
import { DashShell } from "@/components/dash/shell";
import { AlHikmaMark } from "@/components/academy-site/brand-mark";
import { BRAND_NAME } from "@/content/academy/brand";
import { getTeachingAcademies } from "@/modules/academy-platform/teaching";

// The frame around a teacher's pages: the same side menu and type as the student's and the academy's own dashboard. It is only drawn for
// someone who teaches; a visitor, or a person who does not teach, gets the page alone (the page itself sends a visitor to sign in and
// tells anyone else where their own area is). Pages re-check the session themselves: layouts are not re-run on client navigation.
export default async function TeacherAreaLayout({ children, params }: LayoutProps<"/[locale]/my-classes">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const { supabase, user } = await getSessionUser();
  if (!user) return <>{children}</>;
  const academies = await getTeachingAcademies(user.id);
  if (academies.length === 0) return <>{children}</>;

  const roles = await loadRoles(supabase, user.id);
  const other = areasFor(roles, locale).find((a) => a.key !== "teacher" && a.key !== "any");
  const academyMode = isAcademyMode();
  return (
    <DashShell locale={locale} title={academyMode ? BRAND_NAME : "Teaching"} kicker="Teacher area"
      mark="T" markNode={academyMode ? <AlHikmaMark size={40} tone="light" /> : undefined}
      nav={[{ href: href(locale, "/my-classes"), label: "My classes", icon: "clock" }]}
      navLabel="Teacher menu"
      viewHref={href(locale, academyMode ? "/" : "/courses")} viewLabel={academyMode ? "Academy website" : "Browse courses"}
      switchHref={other?.href} switchLabel={other?.menu}
      footerLinks={[{ href: href(locale, "/account"), label: "Account", icon: "settings" }]}
      signOutLabel="Sign out" who={user.email}>
      {children}
    </DashShell>
  );
}
