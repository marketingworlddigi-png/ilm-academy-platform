import Link from "next/link";
import { AcademyLogo } from "./brand-mark";
import { BRAND_NAME, ENROLL_HREF, TRIAL_HREF, contact } from "@/content/academy/brand";
import { COURSES, GROUPS, GROUP_ORDER, type Course } from "@/content/academy/courses";
import { siteCourses } from "@/lib/site-courses-live";
import { AUDIENCES } from "@/content/academy/audiences";
import { PLACES } from "@/content/academy/places";
import { defaultLocale } from "@/lib/i18n/config";
import { AcademyNav, type NavData } from "./nav";
import { LoginStrip } from "./login-strip";

/** Teachers sign in on the same page as students and land on My classes. */
export const TEACHER_LOGIN_HREF = "/login?next=%2Fmy-classes";

/** The academy's own header: a plain bar with the name, the menus and the trial button. The platform header is not used on this site. */
export function academyNavData(courses: Course[] = COURSES): NavData {
  return {
    courses: GROUP_ORDER.map((id) => ({
      id, name: GROUPS[id].name, blurb: GROUPS[id].blurb,
      items: courses.filter((c) => c.group === id).map((c) => ({ href: `/courses/${c.slug}`, label: c.name })),
    })),
    audiences: AUDIENCES.map((a) => ({ href: `/for/${a.slug}`, label: a.name })),
    places: PLACES.map((p) => ({ href: `/online-quran-classes/${p.slug}`, label: `Quran classes in ${p.short}` })),
    main: [
      { href: "/fees", label: "Fees" },
      { href: "/teachers", label: "Teachers" },
      { href: "/how-it-works", label: "How it works" },
    ],
    more: [
      { href: "/about", label: "About us" },
      { href: "/faq", label: "Questions and answers" },
      { href: "/guides", label: "Guides" },
      { href: "/contact", label: "Contact" },
    ],
    trialHref: TRIAL_HREF,
    enrollHref: ENROLL_HREF,
    loginHref: "/login",
    teacherLoginHref: TEACHER_LOGIN_HREF,
    accountHref: "/learn",
    profileHref: "/account",
    locale: defaultLocale,
  };
}

export async function AcademyHeader() {
  const courses = await siteCourses();
  return (
    <>
      {/* Before the sticky header, so it is the first thing on the page and scrolls away while the header stays. */}
      <LoginStrip studentHref="/login" teacherHref={TEACHER_LOGIN_HREF} studentAreaHref="/learn" teacherAreaHref="/my-classes" email={contact().email} />
      <header className="sticky top-0 z-40 border-b border-line bg-sheet/95 backdrop-blur supports-[backdrop-filter]:bg-sheet/85">
        <div className="mx-auto flex h-[4.25rem] max-w-6xl items-center gap-3 px-5">
          <Link href="/" aria-label={`${BRAND_NAME}, home`} className="shrink-0">
            {/* The mark with "Al Hikma" over "QURAN ACADEMY". The stacked name is narrow, so it also leaves room for the trial button on a phone. */}
            <AcademyLogo size={42} />
          </Link>
          <AcademyNav data={academyNavData(courses)} />
        </div>
      </header>
    </>
  );
}
