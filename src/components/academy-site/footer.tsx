import Link from "next/link";
import { AcademyLogo } from "./brand-mark";
import { BRAND_NAME, contact } from "@/content/academy/brand";
import { courseBySlug } from "@/content/academy/courses";
import { ArrowIcon, MailIcon, WhatsAppIcon } from "./icons";
import { AUDIENCES } from "@/content/academy/audiences";
import { PLACES } from "@/content/academy/places";
import { POLICIES } from "@/content/academy/policies";
import { PHOTO_CREDITS_SHOWN } from "@/lib/site-routes";
import { REFER_HREF } from "@/content/academy/refer";
import { ReferralFooterLink } from "./referral-footer-link";
import { LoginIcon } from "./login-icon";

const POLICY_LABEL: Record<string, string> = { safeguarding: "Child safety", privacy: "Privacy", terms: "Terms", refunds: "Refunds" };
const AUDIENCE_LABEL: Record<string, string> = { kids: "kids", adults: "adults", sisters: "sisters", "new-muslims": "new Muslims" };
const col = "text-xs font-bold uppercase tracking-[0.18em] text-gold";
const a = "text-white/80 transition-colors hover:text-gold";

// The footer lists the courses people look for first; the rest are one link away on the courses page.
const FOOTER_COURSE_SLUGS = ["noorani-qaida", "quran-reading", "tajweed", "quran-hifz", "daily-duas", "tafsir", "arabic-for-the-quran", "islam-for-new-muslims"];
const FOOTER_COURSES = FOOTER_COURSE_SLUGS.map((s) => courseBySlug(s)).filter((x): x is NonNullable<typeof x> => Boolean(x));

export function AcademyFooter() {
  const c = contact();
  const year = new Date().getFullYear();
  return (
    <footer className="khatam relative overflow-hidden text-white">
      <div className="relative mx-auto grid max-w-6xl gap-10 px-5 py-14 sm:grid-cols-2 lg:grid-cols-[1.5fr_1fr_1.25fr_1fr]">
        <div>
          <span className="flex items-center gap-2.5">
            <AcademyLogo tone="light" size={44} />
          </span>
          <p className="mt-4 max-w-xs text-sm leading-relaxed text-white/70">
            Live Quran and Islamic studies lessons online, one-to-one or in small groups, with male and female teachers. For families in the USA, the UK, Canada, Australia and Europe.
          </p>
          {(c.email || c.whatsapp) && (
            <ul className="mt-4 space-y-1 text-sm">
              {c.email && (
                <li>
                  <a className={`${a} inline-flex items-center gap-2`} href={`mailto:${c.email}`}>
                    <MailIcon className="h-5 w-5 shrink-0" />
                    <span className="sr-only">Email </span>
                    {c.email}
                  </a>
                </li>
              )}
              {c.whatsapp && (
                <li>
                  <a className={`${a} inline-flex items-center gap-2`} href={c.whatsapp.href} rel="noopener">
                    <WhatsAppIcon className="h-5 w-5 shrink-0" />
                    <span className="sr-only">WhatsApp </span>
                    {c.whatsapp.display}
                  </a>
                </li>
              )}
            </ul>
          )}
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <Link href="/free-trial" className="inline-flex rounded-[10px] bg-gold px-5 py-2.5 text-sm font-bold text-ink transition-shadow hover:shadow-[0_0_0_4px_rgba(245,166,35,0.28)]">Book a free trial class</Link>
            <Link href="/enroll" className="inline-flex rounded-[10px] border border-white/45 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:border-gold hover:text-gold">Enroll now</Link>
          </div>
        </div>

        <nav aria-label="Courses">
          <p className={col}>Courses</p>
          <ul className="mt-4 space-y-2.5 text-sm">
            {FOOTER_COURSES.map((x) => <li key={x.slug}><Link href={`/courses/${x.slug}`} className={a}>{x.name}</Link></li>)}
            <li className="pt-1">
              <Link href="/courses" className="inline-flex items-center gap-1.5 font-semibold text-gold underline-offset-4 hover:underline">
                See all courses<ArrowIcon className="size-4" />
              </Link>
            </li>
          </ul>
        </nav>

        <nav aria-label="Learn with us">
          <p className={col}>Learn with us</p>
          <ul className="mt-4 space-y-2.5 text-sm">
            {AUDIENCES.map((x) => <li key={x.slug}><Link href={`/for/${x.slug}`} className={a}>Quran classes for {AUDIENCE_LABEL[x.slug] ?? x.name}</Link></li>)}
            {PLACES.map((x) => <li key={x.slug}><Link href={`/online-quran-classes/${x.slug}`} className={a}>Quran classes in {x.short}</Link></li>)}
          </ul>
        </nav>

        <nav aria-label="The academy">
          <p className={col}>The academy</p>
          <ul className="mt-4 space-y-2.5 text-sm">
            <li><Link href="/fees" className={a}>Fees</Link></li>
            <li><Link href="/teachers" className={a}>Our teachers</Link></li>
            <li><Link href="/how-it-works" className={a}>How it works</Link></li>
            <li><Link href="/about" className={a}>About us</Link></li>
            <li><Link href="/faq" className={a}>Questions and answers</Link></li>
            <li><Link href="/guides" className={a}>Guides</Link></li>
            <ReferralFooterLink href={REFER_HREF} className={a} />
            <li><Link href="/contact" className={a}>Contact</Link></li>
          </ul>
        </nav>
      </div>

      <div className="relative border-t border-white/10">
        <div className="mx-auto flex max-w-6xl flex-col gap-3 px-5 py-4 text-sm text-white/60 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-col gap-1 sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-6">
            <p>&copy; {year} {BRAND_NAME}. All rights reserved.</p>
            <ul className="flex flex-wrap gap-x-5 gap-y-1">
              {POLICIES.map((p) => <li key={p.slug}><Link href={`/${p.slug}`} className="transition-colors hover:text-gold">{POLICY_LABEL[p.slug] ?? p.title}</Link></li>)}
              {PHOTO_CREDITS_SHOWN && <li><Link href="/photo-credits" className="transition-colors hover:text-gold">Photo credits</Link></li>}
            </ul>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center">
            <Link href="/login" className="inline-flex min-h-8 items-center justify-center gap-1.5 whitespace-nowrap rounded-full bg-gold px-3.5 py-0.5 text-[0.8rem] font-bold text-ink transition-shadow hover:shadow-[0_0_0_3px_rgba(245,166,35,0.28)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold">
              <LoginIcon kind="student" size={15} />
              Student login
            </Link>
            <Link href="/login?for=team" className="inline-flex min-h-8 items-center justify-center gap-1.5 whitespace-nowrap rounded-full border border-white/45 px-3.5 py-0.5 text-[0.8rem] font-semibold text-white transition-colors hover:border-gold hover:text-gold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold">
              <LoginIcon kind="teacher" size={15} />
              Teacher login
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
