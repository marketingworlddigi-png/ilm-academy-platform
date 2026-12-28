import Link from "next/link";
import { Logo, LogoMark } from "./logo";
import { MobileMenu } from "./mobile-menu";
import { MAIN_BAR_ID, TopBar } from "./top-bar";
import { HeaderAuth } from "./header-auth";
import { LocaleSwitch } from "./locale-switch";
import { LibraryMenu } from "./library-menu";
import { NavDropdown } from "./nav-dropdown";
import { href, locales, type Locale } from "@/lib/i18n/config";
import { getT, msg } from "@/lib/i18n/t";
import { createPublicClient } from "@/lib/supabase/public";
import { listLibraryMenu, toMenuBoards, type MenuBoard } from "@/modules/library/queries";

const LANG_LABEL: Record<Locale, string> = { "en-pk": "English", "ur-pk": "اردو", ar: "العربية" };
const NAV = [["/courses", msg("Courses")], ["/pricing", msg("Pricing")]] as const;
// Library is the last item of the bar, after the Explore dropdown (phones follow the same order).
const LIBRARY = ["/library", msg("Library")] as const;
// Grouped into one dropdown so the bar never overflows (see the mega-menu rule).
const EXPLORE: Array<[string, string, string]> = [
  ["/programs", msg("Course topics"), msg("Qur'an, Aalim, Arabic and more")],
  ["/darse-nizami", msg("The Darse Nizami"), msg("The eight years, stage by stage")],
  ["/subjects", msg("The ten subjects"), msg("Nahw to Faraid, each explained")],
  ["/guides", msg("Study guides"), msg("How to study, memorise and revise")],
  ["/glossary", msg("Glossary"), msg("Terms every student meets")],
  ["/how-it-works", msg("How it works"), msg("For students")],
  ["/for-academies", msg("For academies"), msg("Publish your courses online")],
  ["/about", msg("About"), msg("Why Ilm Academy exists")],
  ["/faq", msg("FAQ"), msg("Courses, books, plans")],
];
const linkCls = "relative whitespace-nowrap py-1 font-semibold text-ink/75 transition-colors after:absolute after:inset-x-0 after:-bottom-0.5 after:h-0.5 after:origin-left after:scale-x-0 after:bg-gold after:transition-transform hover:text-ink hover:after:scale-x-100";
// The same links on the dark compact bar.
const barLinkCls = "relative whitespace-nowrap py-2 text-sm font-semibold text-white/80 transition-colors after:absolute after:inset-x-0 after:bottom-1 after:h-0.5 after:origin-left after:scale-x-0 after:bg-gold after:transition-transform hover:text-white hover:after:scale-x-100";

/** Boards and darajat for the Library menu. One small public query; if it fails or times out the menu simply shows without the board lists. */
async function loadLibraryMenu(locale: Locale): Promise<MenuBoard[]> {
  try { return toMenuBoards(await listLibraryMenu(createPublicClient()), locale); } catch { return []; }
}

// No per-request auth lookup, so public pages stay cacheable. "My learning" redirects to sign-in when needed.
//
// Two parts. The slim bar on top (TopBar) is pinned for the whole page. The main row below it (logo and navigation) is in normal
// flow and scrolls away; once it has gone, the slim bar turns into a compact header with the sign-in and sign-up buttons.
// The wrapper is display: contents so the pinned bar can stick against the page, not against a header box that scrolls off.
export async function SiteHeader({ locale }: { locale: Locale }) {
  const t = getT(locale);
  const boards = await loadLibraryMenu(locale);
  const langs = locales.map((l) => ({ code: l, label: LANG_LABEL[l] }));
  const authLabels = { myLearning: t("My learning"), signOut: t("Sign out"), signIn: t("Student Login"), start: t("Create free account") };
  const account = { accountHref: href(locale, "/learn"), loginHref: href(locale, "/login"), signupHref: href(locale, "/signup") };
  const language = <LocaleSwitch langs={langs} current={locale} label={t("Language")} />;

  // The navigation is built once per bar: the main row and the compact bar differ only in link colour.
  const mainLinks = (cls: string) => NAV.map(([p, label]) => <Link key={p} href={href(locale, p)} className={cls}>{t(label)}</Link>);
  const library = (cls: string) => <LibraryMenu locale={locale} boards={boards} linkClass={cls} />;
  const explore = (cls: string) => (
    <NavDropdown>
      <button type="button" aria-haspopup="true" className={`${cls} inline-flex items-center gap-1.5`}>
        {t("Explore")}
        <svg aria-hidden="true" width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="1.6" className="nav-dd-chev transition-transform group-focus-within:rotate-180 group-hover:rotate-180"><path d="M2 3.5l3 3 3-3" /></svg>
      </button>
      <div className="nav-dd-panel invisible absolute start-1/2 top-full z-50 w-[22rem] -translate-x-1/2 pt-3 opacity-0 transition-all duration-150 group-focus-within:visible group-focus-within:opacity-100 group-hover:visible group-hover:opacity-100 rtl:translate-x-1/2">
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
    </NavDropdown>
  );

  const menu = {
    locale, ...account, langs,
    labels: { menu: t("Menu"), language: t("Language"), ...authLabels },
    nav: [
      ...NAV.map(([p, label]) => ({ href: href(locale, p), label: t(label) })),
      ...EXPLORE.map(([p, label]) => ({ href: href(locale, p), label: t(label) })),
      {
        href: href(locale, LIBRARY[0]), label: t(LIBRARY[1]),
        // Library expands in place on phones: boards, then their darajat
        ...(boards.length > 0 ? { toggleLabel: t("Library menu"), groups: boards.map((b) => ({
          href: href(locale, `/library/${b.slug}`), label: b.name,
          items: b.levels.map((l) => ({ href: href(locale, `/library/${b.slug}/${l.slug}`), label: l.name })),
        })) } : {}),
      },
    ],
    search: { action: href(locale, "/search"), label: t("Search books and courses"), submit: t("Search") },
  };

  return (
    <header className="contents">
      <TopBar
        idle={
          <div className="flex w-full items-center justify-between gap-4">
            <p className="hidden items-center gap-3 text-white/80 sm:flex">
              <span lang="ar" dir="rtl" className="arabic-title text-base leading-none text-gold">بسم الله الرحمن الرحيم</span>
              <span aria-hidden="true" className="h-3 w-px bg-white/30" />
              {t("Islamic courses and a library of books, in English, Urdu and Arabic")}
            </p>
            {language}
          </div>
        }
        scrolled={
          <div className="flex w-full items-center gap-4 lg:gap-6">
            <Link href={href(locale)} aria-label={t("Ilm Academy home")} className="flex shrink-0 items-center gap-2">
              <LogoMark size={26} tone="light" />
              <span className="font-display text-xl leading-none text-white max-[350px]:hidden">Ilm Academy</span>
            </Link>
            <span aria-hidden="true" className="hidden h-4 w-px bg-white/25 lg:block" />
            <nav aria-label={t("Menu")} className="hidden items-center gap-6 lg:flex">
              {mainLinks(barLinkCls)}
              {explore(barLinkCls)}
              {library(barLinkCls)}
            </nav>
            <div className="ms-auto flex items-center gap-2 sm:gap-3">
              <div className="hidden xl:block">{language}</div>
              <HeaderAuth tone="bar" locale={locale} labels={authLabels} {...account} />
              <MobileMenu {...menu} tone="bar" />
            </div>
          </div>
        }
      />
      <div id={MAIN_BAR_ID} className="relative z-40 shrink-0 border-b border-line bg-surface">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-x-6 px-5 py-3">
          <Link href={href(locale)} aria-label={t("Ilm Academy home")}><Logo /></Link>
          <nav aria-label={t("Primary")} className="hidden items-center gap-7 text-[0.95rem] lg:flex">
            {mainLinks(linkCls)}
            {explore(linkCls)}
            {library(linkCls)}
          </nav>
          <div className="hidden items-center gap-2 lg:flex">
            <HeaderAuth locale={locale} labels={authLabels} {...account} />
          </div>
          <MobileMenu {...menu} />
        </div>
      </div>
    </header>
  );
}
