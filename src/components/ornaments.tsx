import Link from "next/link";
import { href, type Locale } from "@/lib/i18n/config";
import { getT, msg } from "@/lib/i18n/t";
import { PROGRAMS } from "@/content/programs";

// Large line-art ornaments in gold. Decorative only (aria-hidden), no raster images.
export function GeoStar({ className = "", spin = "spin-slow" }: { className?: string; spin?: "spin-slow" | "spin-slower" | "" }) {
  const sq = (r: number) => <rect x={100 - r} y={100 - r} width={r * 2} height={r * 2} />;
  return (
    <svg aria-hidden="true" viewBox="0 0 200 200" fill="none" stroke="#f5a623" strokeWidth="0.6" vectorEffect="non-scaling-stroke" className={`${spin} pointer-events-none select-none ${className}`}>
      <g style={{ vectorEffect: "non-scaling-stroke" }}>
        <circle cx="100" cy="100" r="97" strokeOpacity=".5" />
        <circle cx="100" cy="100" r="92" strokeOpacity=".25" />
        <g strokeOpacity=".7">{sq(66)}<g transform="rotate(45 100 100)">{sq(66)}</g></g>
        <g strokeOpacity=".5" transform="rotate(22.5 100 100)">{sq(52)}<g transform="rotate(45 100 100)">{sq(52)}</g></g>
        <circle cx="100" cy="100" r="40" strokeOpacity=".4" />
        <g strokeOpacity=".35"><g transform="rotate(0 100 100)">{sq(28)}</g><g transform="rotate(45 100 100)">{sq(28)}</g></g>
        <circle cx="100" cy="100" r="3" fill="#f5a623" stroke="none" />
      </g>
    </svg>
  );
}

/**
 * The strip under the hero, scrolling slowly. The course topics come first and are the point of it: each one opens its page.
 * The Darse Nizami sciences that are not a course topic of their own follow, dimmer and not linked. Real names, no figures.
 */
const SCIENCES: Array<[string, string]> = [
  ["النحو", msg("Nahw")], ["الصرف", msg("Sarf")], ["الفقه", msg("Fiqh")], ["أصول الفقه", msg("Usul al-Fiqh")],
  ["المنطق", msg("Mantiq")], ["البلاغة", msg("Balaghah")], ["العقيدة", msg("Aqidah")], ["الفرائض", msg("Faraid")],
];
const SECONDS_PER_ITEM = 3.4;

export function SubjectMarquee({ locale }: { locale: Locale }) {
  const t = getT(locale);
  // Latin capitals take wide letter-spacing; Urdu and Arabic letters must stay joined, so they get none.
  const label = locale === "en-pk" ? "text-xs font-semibold uppercase tracking-[0.22em]" : "text-sm font-semibold";
  const row = (hidden: boolean) => (
    <ul aria-hidden={hidden || undefined} className="flex shrink-0 items-center">
      {PROGRAMS.map((p) => (
        <li key={p.slug} className="pe-6">
          <Link href={href(locale, `/programs/${p.slug}`)} tabIndex={hidden ? -1 : undefined} className="group flex items-center gap-6 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-gold">
            <span lang="ar" dir="rtl" className="arabic-title text-3xl text-white/90 transition-colors group-hover:text-gold">{p.ar}</span>
            {locale !== "ar" && <span className={`${label} text-gold`}>{t(p.name)}</span>}
            <span aria-hidden="true" className="h-1.5 w-1.5 rotate-45 bg-gold/70" />
          </Link>
        </li>
      ))}
      <li aria-hidden="true" className="me-6 h-9 w-px bg-gold/40" />
      {SCIENCES.map(([ar, en]) => (
        <li key={en} className="flex items-center gap-6 pe-6">
          <span lang="ar" dir="rtl" className="arabic-title text-3xl text-white/55">{ar}</span>
          {locale !== "ar" && <span className={`${label} text-gold/55`}>{t(en)}</span>}
          <span aria-hidden="true" className="h-1.5 w-1.5 rotate-45 bg-gold/40" />
        </li>
      ))}
    </ul>
  );
  return (
    <div className="marquee overflow-hidden border-t border-gold/25 py-5 [mask-image:linear-gradient(90deg,transparent,#000_8%,#000_92%,transparent)]">
      <div className="marquee-track" style={{ animationDuration: `${(PROGRAMS.length + SCIENCES.length) * SECONDS_PER_ITEM}s` }}>{row(false)}{row(true)}</div>
    </div>
  );
}
