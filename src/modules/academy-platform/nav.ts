import type { NavItem } from "@/components/dash/dash-nav";
import type { Access, Scope } from "./data";

// The side menus of the two dashboards. They live here, apart from the layouts, so who sees which item can be tested without a database.
// Items of one group must stay next to each other: the menu prints a caption above the first item of each run.

/** Same rule as `can` in data.ts (that file needs the server, this one must not): the owner and full administrators may use everything, a helper only the areas their role covers. */
const allows = (access: Access, scope: Scope): boolean => access.full || access.scopes.includes(scope);

export type AcademyNavCounts = {
  admissionsNew?: number;
  requestsWaiting?: number;
  feesPending?: number;
  /** Lesson submissions plus student questions waiting for a teacher. */
  courseWork?: number;
  unread?: number;
};

/**
 * One academy's dashboard menu. `house` is the owner's own academy: its website forms land in the Requests inbox, and it has no
 * monthly bill (it is the host), so Billing is left out.
 */
export function academyNav(opts: { access: Access; house: boolean; path: (path: string) => string; counts: AcademyNavCounts }): NavItem[] {
  const { access, house, path: p, counts } = opts;
  const full = access.full;
  const items: (NavItem | false)[] = [
    // Today: what needs a look first.
    { href: p(""), label: "Overview", icon: "home", exact: true, group: "Today" },
    allows(access, "admissions") && { href: p("/enquiries"), label: house ? "Requests" : "Questions", icon: "mail", badge: counts.requestsWaiting, group: "Today" },
    { href: p("/notifications"), label: "Notifications", icon: "bell", badge: counts.unread, group: "Today" },
    // People.
    allows(access, "students") && { href: p("/students"), label: "Students", icon: "users", group: "People" },
    allows(access, "students") && { href: p("/parents"), label: "Parents", icon: "heart", group: "People" },
    allows(access, "admissions") && { href: p("/admissions"), label: "Admissions", icon: "inbox", badge: counts.admissionsNew, group: "People" },
    full && { href: p("/teachers"), label: "Team", icon: "teacher", group: "People" },
    // Teaching.
    allows(access, "classes") && { href: p("/classes"), label: "Classes", icon: "clock", group: "Teaching" },
    full && { href: p("/courses"), label: "Courses", icon: "book", badge: counts.courseWork, group: "Teaching" },
    allows(access, "classes") && { href: p("/reports"), label: "Report cards", icon: "award", group: "Teaching" },
    allows(access, "classes") && { href: p("/hifz"), label: "Hifz diary", icon: "book", group: "Teaching" },
    allows(access, "classes") && { href: p("/recitations"), label: "Recitations", icon: "play", group: "Teaching" },
    allows(access, "classes") && { href: p("/library"), label: "Library", icon: "folder", group: "Teaching" },
    full && { href: p("/certificates"), label: "Certificates", icon: "award", group: "Teaching" },
    // Money.
    allows(access, "fees") && { href: p("/fees"), label: "Fees", icon: "wallet", badge: counts.feesPending, group: "Money" },
    full && !house && { href: p("/billing"), label: "Billing", icon: "card", group: "Money" },
    full && { href: p("/insights"), label: "Insights", icon: "chart", group: "Money" },
    // Website: what the public sees.
    full && { href: p("/branding"), label: "Branding", icon: "palette", group: "Website" },
    full && { href: p("/reviews"), label: "Reviews", icon: "star", group: "Website" },
    full && { href: p("/share"), label: "Share your page", icon: "share", group: "Website" },
    full && { href: p("/domain"), label: "Web address", icon: "globe", group: "Website" },
    allows(access, "announcements") && { href: p("/announcements"), label: "Announcements", icon: "megaphone", group: "Website" },
    // Account.
    { href: p("/guide"), label: "How to use", icon: "play", group: "Account" },
    full && { href: p("/settings"), label: "Settings", icon: "settings", group: "Account" },
  ];
  return items.filter((n): n is NavItem => !!n);
}

/**
 * The main dashboard menu, for the platform owner. On the academy's own website only the business of hosting other academies
 * is left; the marketplace tools (boards, subjects, resources, student plans, payment methods) are hidden, not deleted, and
 * come back when the site runs as the full platform.
 */
export function mainNav(opts: {
  house: { slug: string; name: string } | null; academyMode: boolean; path: (path: string) => string;
  counts: { academiesPending?: number; billingAwaiting?: number };
}): NavItem[] {
  const { house, academyMode, path: p, counts } = opts;
  const marketplace = !academyMode;
  const pay = academyMode ? "Payments" : "Student payments";
  const items: (NavItem | false)[] = [
    // The owner's own academy sits above the business of hosting partner academies.
    !!house && { href: p(`/academy/${house.slug}`), label: house.name, icon: "star", group: "My academy" },
    { href: p("/admin/overview"), label: "Overview", icon: "home", exact: true, group: "Academies business" },
    { href: p("/admin/academies"), label: "Academies", icon: "building", badge: counts.academiesPending, group: "Academies business" },
    { href: p("/admin/academy-billing"), label: "Academy billing", icon: "wallet", badge: counts.billingAwaiting, group: "Academies business" },
    { href: p("/admin/fees"), label: "Fees, all academies", icon: "chart", group: "Academies business" },
    { href: p("/admin/academy-plans"), label: "Academy plans", icon: "layers", group: "Academies business" },
    { href: p("/admin/activity"), label: "Activity", icon: "activity", group: "Academies business" },
    { href: p("/admin/courses"), label: "Course review", icon: "book", group: "Learning" },
    { href: p("/admin/students"), label: "Students", icon: "users", group: "Learning" },
    marketplace && { href: p("/admin/boards"), label: "Boards and levels", icon: "layers", group: "Library" },
    marketplace && { href: p("/admin/subjects"), label: "Subjects", icon: "book", group: "Library" },
    marketplace && { href: p("/admin/resources"), label: "Resources", icon: "upload", group: "Library" },
    { href: p("/admin/payments"), label: "Student payments", icon: "card", group: pay },
    marketplace && { href: p("/admin/plans"), label: "Student plans", icon: "star", group: pay },
    marketplace && { href: p("/admin/payment-methods"), label: "Payment methods", icon: "settings", group: pay },
  ];
  return items.filter((n): n is NavItem => !!n);
}
