import { brandLines } from "@/content/academy/brand";

/**
 * The academy's own mark and logo lockup.
 *
 * The mark is one idea: a pointed arch (the shape of a mosque window and of a doorway) split down the middle so that the two halves
 * also read as an open book. One half is teal, the other gold. There is no gradient, no outline, no ornament, no star and no crescent,
 * so it stays calm next to the photographs and holds up at 16 px as well as on a signboard.
 *
 * Construction, on a 64 unit grid: the arch is 48 wide and 50 tall; each side is an arc of radius 40 whose centre sits on the opposite
 * springing point, which gives the pointed top; a 4.4 unit gutter splits it. The viewBox is cropped to the arch plus one or two
 * units of air so the mark fills the box it is given.
 *
 *   tone "dark"  : teal and gold, for the light header and for pages.
 *   tone "light" : cream and gold, for the dark footer panel.
 *
 * The same drawing is in `src/app/icon.svg` (tab icon), and it was used to render `apple-icon.png`, `favicon.ico` and
 * `public/og-academy.png`; redraw those if the mark changes.
 *
 * `src/components/logo.tsx` is the platform's Ilm Academy mark. It is not used on this site and is left as it was.
 */

const TEAL = "#0b5565";
const GOLD = "#e8a21a";
const CREAM = "#fff8ea";

const LEFT = "M29.8 56H8V42.66A40 40 0 0 1 29.8 7.04Z";
const RIGHT = "M34.2 56H56V42.66A40 40 0 0 0 34.2 7.04Z";

export function AlHikmaMark({ size = 40, tone = "dark", className }: {
  size?: number; tone?: "dark" | "light"; className?: string;
}) {
  return (
    <svg width={size} height={size} viewBox="6 5 52 52" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false" className={className}>
      <path d={LEFT} fill={tone === "light" ? CREAM : TEAL} />
      <path d={RIGHT} fill={GOLD} />
    </svg>
  );
}

/**
 * The mark with the name set beside it: "Al Hikma" in the display face over "QURAN ACADEMY" in small tracked capitals.
 * A name that does not end in Academy, Institute or School is set on one line without the second row.
 */
export function AcademyLogo({ tone = "dark", size = 40, className = "" }: { tone?: "dark" | "light"; size?: number; className?: string }) {
  const { main, sub } = brandLines();
  const light = tone === "light";
  return (
    <span className={`flex items-center gap-3 ${className}`}>
      <AlHikmaMark size={size} tone={tone} />
      <span className="flex flex-col leading-none">
        <span className={`font-display text-[1.55rem] tracking-[-0.005em] sm:text-[1.7rem] xl:text-[1.6rem] ${light ? "text-white" : "text-primary-dark"}`}>{main}</span>
        {sub && (
          <span className={`mt-[5px] font-sans text-[0.58rem] font-bold uppercase tracking-[0.24em] sm:text-[0.62rem] ${light ? "text-gold" : "text-gold-deep"}`}>{sub}</span>
        )}
      </span>
    </span>
  );
}
