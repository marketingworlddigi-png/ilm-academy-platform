import Link from "next/link";
import { Logo } from "./logo";
import { href, type Locale } from "@/lib/i18n/config";
import { getT, msg } from "@/lib/i18n/t";
import { SUBJECTS, subjectName } from "@/content/subjects";

const COLUMNS: Array<{ title: string; links: Array<[string, string]> }> = [
  { title: msg("Learn"), links: [["/library", msg("Library")], ["/courses", msg("Courses")], ["/programs", msg("Course topics")], ["/subjects", msg("The ten subjects")], ["/guides", msg("Study guides")], ["/glossary", msg("Glossary")], ["/darse-nizami", msg("The Darse Nizami")], ["/pricing", msg("Pricing")]] },
  { title: msg("Teach"), links: [["/for-academies", msg("For academies")], ["/academy/register", msg("Register your academy")], ["/login?as=academy", msg("Academy login")]] },
  { title: msg("About"), links: [["/about", msg("About Ilm Academy")], ["/how-it-works", msg("How it works")], ["/copyright", msg("Copyright")], ["/photo-credits", msg("Photo credits")], ["/faq", msg("FAQ")]] },
  { title: msg("Account"), links: [["/login", msg("Sign in")], ["/signup", msg("Create account")], ["/quick-admission", msg("Quick admission")]] },
];

export function SiteFooter({ locale }: { locale: Locale }) {
  const t = getT(locale);
  return (
    <footer className="khatam relative overflow-hidden text-white">
      {/* The Urdu name as a large watermark: purely decorative, hidden from assistive technology. */}
      <span aria-hidden="true" lang="ur" dir="rtl" className="urdu pointer-events-none absolute -bottom-10 end-4 select-none text-[9rem] font-bold leading-none text-white/[0.05] sm:text-[14rem]">علم</span>
      <div className="relative mx-auto grid max-w-6xl gap-10 px-5 py-14 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_1fr_1fr_1fr]">
        <div>
          <Logo tone="light" />
          <p className="mt-4 max-w-xs text-sm leading-relaxed text-white/70">{t("Islamic courses online: Qur'an, Arabic, hadith, fiqh and the Darse Nizami, with a library of books and notes.")}</p>
        </div>
        <nav aria-label={t("Subjects")}>
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-gold">{t("Subjects")}</p>
          <ul className="mt-4 space-y-2.5 text-sm">
            {SUBJECTS.slice(0, 6).map((s) => (
              <li key={s.slug}><Link href={href(locale, `/subjects/${s.slug}`)} className="text-white/80 transition-colors hover:text-gold">{subjectName(s, locale)}</Link></li>
            ))}
          </ul>
        </nav>
        {COLUMNS.map((c) => (
          <nav key={c.title} aria-label={t(c.title)}>
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-gold">{t(c.title)}</p>
            <ul className="mt-4 space-y-2.5 text-sm">
              {c.links.map(([p, label]) => (
                <li key={p}><Link href={href(locale, p)} className="text-white/80 transition-colors hover:text-gold">{t(label)}</Link></li>
              ))}
            </ul>
          </nav>
        ))}
      </div>
      <div className="relative border-t border-white/10">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-5 py-5 text-xs text-white/60">
          <p>{t("© {year} Ilm Academy. All rights reserved.", { year: new Date().getFullYear() })}</p>
          <p lang="ar" dir="rtl" className="arabic-title text-lg text-gold/80">بسم الله الرحمن الرحيم</p>
        </div>
      </div>
    </footer>
  );
}
