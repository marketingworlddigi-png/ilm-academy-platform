import Link from "next/link";
import { Logo } from "./logo";
import { MobileMenu } from "./mobile-menu";
import { HeaderAuth } from "./header-auth";
import { LocaleSwitch } from "./locale-switch";
import { href, locales, type Locale } from "@/lib/i18n/config";
import { getT, msg } from "@/lib/i18n/t";

const LANG_LABEL: Record<Locale, string> = { "en-pk": "English", "ur-pk": "اردو", ar: "العربية" };
const NAV = [["/library", msg("Library")], ["/courses", msg("Courses")], ["/pricing", msg("Pricing")]] as const;
// Grouped into one dropdown so the bar never overflows (see the mega-menu rule).
const EXPLORE: Array<[string, string, string]> = [
  ["/darse-nizami", msg("The Darse Nizami"), msg("The eight years, stage by stage")],
  ["/subjects", msg("The ten subjects"), msg("Nahw to Faraid, each explained")],
  ["/guides", msg("Study guides"), msg("How to study, memorise and revise")],
  ["/glossary", msg("Glossary"), msg("Terms every student meets")],
  ["/how-it-works", msg("How it works"), msg("For students")],
  ["/for-academies", msg("For academies"), msg("Publish your courses online")],
  ["/about", msg("About"), msg("Why Ilm Academy exists")],
  ["/faq", msg("FAQ"), msg("Syllabus, books, plans")],
];
const linkCls = "relative whitespace-nowrap py-1 font-semibold text-ink/75 transition-colors after:absolute after:inset-x-0 after:-bottom-0.5 after:h-0.5 after:origin-left after:scale-x-0 after:bg-gold after:transition-transform hover:text-ink hover:after:scale-x-100";

// Static on purpose: no per-request auth lookup so public pages stay cacheable. "My learning" redirects to sign-in when needed.
export function SiteHeader({ locale }: { locale: Locale }) {
  const t = getT(locale);
  const langs = locales.map((l) => ({ code: l, label: LANG_LABEL[l] }));
  const authLabels = { myLearning: t("My learning"), signOut: t("Sign out"), signIn: t("Sign in"), start: t("Start learning free") };
  return (
    <header className="sticky top-0 z-40">
      <div className="hidden bg-primary-dark text-white md:block">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-2 text-xs">
          <p className="hidden items-center gap-3 text-white/80 sm:flex">
            <span lang="ar" dir="rtl" className="arabic-title text-base leading-none text-gold">بسم الله الرحمن الرحيم</span>
            <span aria-hidden="true" className="h-3 w-px bg-white/30" />
            {t("Kanz-ul-Madaris and Tanzeem-ul-Madaris syllabus, organised year by year")}
          </p>
          <LocaleSwitch langs={langs} current={locale} label={t("Language")} />
        </div>
      </div>
      <div className="border-b border-line bg-surface/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-x-6 px-5 py-3">
          <Link href={href(locale)} aria-label={t("Ilm Academy home")}><Logo /></Link>
          <nav aria-label={t("Primary")} className="hidden items-center gap-7 text-[0.95rem] md:flex">
            {NAV.map(([p, label]) => (
              <Link key={p} href={href(locale, p)} className={linkCls}>{t(label)}</Link>
            ))}
            <div className="group relative">
              <button type="button" aria-haspopup="true" className={`${linkCls} inline-flex items-center gap-1.5`}>
                {t("Explore")}
                <svg aria-hidden="true" width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="1.6" className="transition-transform group-focus-within:rotate-180 group-hover:rotate-180"><path d="M2 3.5l3 3 3-3" /></svg>
              </button>
              <div className="invisible absolute start-1/2 top-full z-50 w-[22rem] -translate-x-1/2 pt-3 opacity-0 transition-all duration-150 group-focus-within:visible group-focus-within:opacity-100 group-hover:visible group-hover:opacity-100 rtl:translate-x-1/2">
                <ul className="overflow-hidden rounded-[10px] border border-line bg-sheet p-2 shadow-xl">
                  {EXPLORE.map(([p, label, note]) => (
                    <li key={p}>
                      <Link href={href(locale, p)} className="block rounded-[6px] px-4 py-2.5 transition-colors hover:bg-surface">
                        <span className="block font-semibold text-ink">{t(label)}</span>
                        <span className="block text-sm text-muted">{t(note)}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </nav>
          <div className="hidden items-center gap-2 md:flex">
            <HeaderAuth locale={locale} labels={authLabels} accountHref={href(locale, "/learn")} loginHref={href(locale, "/login")} signupHref={href(locale, "/signup")} />
          </div>
          <MobileMenu locale={locale} accountHref={href(locale, "/learn")} loginHref={href(locale, "/login")} signupHref={href(locale, "/signup")}
            labels={{ menu: t("Menu"), language: t("Language"), ...authLabels }}
            nav={[...NAV.map(([p, label]) => ({ href: href(locale, p), label: t(label) })), ...EXPLORE.map(([p, label]) => ({ href: href(locale, p), label: t(label) }))]}
            langs={langs} />
        </div>
      </div>
    </header>
  );
}
