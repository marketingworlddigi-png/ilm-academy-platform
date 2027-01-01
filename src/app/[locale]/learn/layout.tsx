import { notFound } from "next/navigation";
import { href, isLocale } from "@/lib/i18n/config";
import { getT } from "@/lib/i18n/t";
import { requireUser } from "@/lib/auth/session";
import { areasFor, loadRoles } from "@/lib/auth/areas";
import { isAcademyMode } from "@/lib/site-mode";
import { DashShell } from "@/components/dash/shell";
import { AlHikmaMark } from "@/components/academy-site/brand-mark";
import { BRAND_NAME } from "@/content/academy/brand";
import { studentNav } from "@/modules/academy-platform/student-nav";
import { getMyAcademies, getMyRollCodes } from "@/modules/academy-platform/student";
import { getMyHifz } from "@/modules/academy-platform/hifz";
import { getMyRecitations } from "@/modules/academy-platform/recitation";
import { getMyLibrary } from "@/modules/academy-platform/library";
import { getMyReviewState } from "@/modules/academy-platform/engagement";
import { getReferralProgram } from "@/modules/academy-platform/referrals";
import { getUnreadCount } from "@/modules/notifications/data";

// The frame around every page of the student's area: the same side menu and type as the academy's own dashboard, so a student reads it
// as a proper workspace and not as a web page. Pages re-check the session themselves: layouts are not re-run on client navigation.
export default async function StudentAreaLayout({ children, params }: LayoutProps<"/[locale]/learn">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = getT(locale);
  const { supabase, user } = await requireUser(locale);
  const [academies, unread, roles, rolls] = await Promise.all([getMyAcademies(user.id), getUnreadCount(), loadRoles(supabase, user.id), getMyRollCodes(user.id)]);
  // The roll number sits under the name when there is just one (in several academies it appears on each academy's own pages instead).
  const roll = rolls.size === 1 ? [...rolls.values()][0] : null;
  // Each of these pages only appears when it has something to show, so no student is sent to an empty screen.
  const some = async <T,>(get: (id: string) => Promise<T>, yes: (v: T) => boolean) => (await Promise.all(academies.map((a) => get(a.id)))).some(yes);
  const [hifz, recitation, library, review, referral] = await Promise.all([
    some(getMyHifz, (rows) => rows.length > 0),
    some(getMyRecitations, (rows) => rows !== null),
    some(getMyLibrary, (rows) => !!rows && rows.length > 0),
    some(getMyReviewState, (r) => !!r?.state),
    some(getReferralProgram, (p) => p?.enabled === true),
  ]);
  const nav = studentNav({
    path: (p) => href(locale, p), say: (en) => t(en), inAcademy: academies.length > 0, unread,
    has: { hifz, recitation, library, review, referral },
  });
  // Someone who is also a teacher or runs an academy gets a way to their other area from the same menu.
  const other = areasFor(roles, locale).find((a) => a.key !== "student" && a.key !== "any");
  const academyMode = isAcademyMode();
  return (
    <DashShell locale={locale} title={academyMode ? BRAND_NAME : t("My learning")} kicker={t("Student area")}
      mark="S" markNode={academyMode ? <AlHikmaMark size={40} tone="light" /> : undefined}
      nav={nav} navLabel={t("Student menu")}
      viewHref={href(locale, academyMode ? "/" : "/courses")} viewLabel={academyMode ? t("Academy website") : t("Browse courses")}
      switchHref={other?.href} switchLabel={other?.menu}
      footerLinks={[{ href: href(locale, "/account"), label: t("Account"), icon: "settings" }]}
      signOutLabel={t("Sign out")} who={roll ? `${t("Roll no.")} ${roll} · ${user.email ?? ""}` : user.email}>
      {children}
    </DashShell>
  );
}
