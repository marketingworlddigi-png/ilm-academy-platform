import Link from "next/link";
import type { CSSProperties } from "react";
import { href, type Locale } from "@/lib/i18n/config";
import { getT } from "@/lib/i18n/t";
import { Arrow, rich } from "@/lib/i18n/rich";
import { SUBJECTS, subjectName } from "@/content/subjects";
import { GeoStar } from "@/components/ornaments";

// Bento layout for the ten subjects: different sizes so the grid reads as a mosaic, not ten identical cards.
const BENTO = [
  "col-span-2 lg:col-span-6 lg:row-span-2",
  "lg:col-span-3", "lg:col-span-3", "lg:col-span-3", "lg:col-span-3",
  "lg:col-span-4", "lg:col-span-4", "lg:col-span-4",
  "lg:col-span-6", "col-span-2 lg:col-span-6",
] as const;

// One hue per tile (teal, coral, plum, blue) so the mosaic is colourful without any two neighbours matching.
const TILE_HUES = ["#0c6a7a", "#c93349", "#7b2d83", "#1b5e9b"] as const;

const EYEBROW = "text-xs font-semibold uppercase tracking-[0.22em] text-gold-deep";

/**
 * The ten subjects as a mosaic of different-sized tiles, each linking to its subject guide. Shared by the home page and the Darse Nizami
 * page so the two never drift apart. It is a full-width band (its own borders and background), so place it between sections.
 */
export function SubjectMosaic({ locale }: { locale: Locale }) {
  const t = getT(locale);
  return (
    <section className="border-y border-line bg-sheet/70">
      <div className="mx-auto max-w-6xl px-5 py-20">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-2xl">
            <p className={EYEBROW}>{t("The ten sciences")}</p>
            <h2 className="m-wipe mt-2 text-4xl sm:text-6xl">{rich(t("Ten subjects, *each with its own guide.*"), "text-primary")}</h2>
            <p className="mt-4 text-lg leading-relaxed text-muted">{t("Open a subject to see what it covers, the texts commonly studied and how to approach it.")}</p>
          </div>
          <Link href={href(locale, "/subjects")} className="text-sm font-semibold text-primary hover:underline">{t("Explore the subjects")} <Arrow /></Link>
        </div>
        <ul className="m-seq mt-10 grid grid-cols-2 gap-2.5 lg:grid-cols-12 lg:gap-3">
          {SUBJECTS.map((s, i) => {
            const big = i === 0;
            return (
              <li key={s.slug} className={`m-pop ${BENTO[i]}`}>
                <Link href={href(locale, `/subjects/${s.slug}`)}
                  style={big ? undefined : ({ "--tile": TILE_HUES[i % TILE_HUES.length] } as CSSProperties)}
                  className={`${big ? "khatam overflow-hidden text-white" : "tile border border-line bg-sheet"} group relative flex h-full min-h-[7.5rem] flex-col justify-between rounded-[12px] p-4 sm:p-5 ${big ? "lg:min-h-[13rem] lg:p-6" : ""}`}>
                  {big && <GeoStar className="absolute -end-20 -top-20 h-80 w-80 opacity-40" />}
                  <span aria-hidden="true" lang="ar" dir="rtl" className={`arabic-title relative text-start !leading-[1.2] ${big ? "gold-shimmer text-[clamp(3rem,5vw,4.5rem)]" : "tile-gold tile-glyph text-3xl sm:text-4xl"}`}>{s.ar}</span>
                  <span className="relative mt-3 block">
                    <span className={`font-display block ${big ? "text-3xl" : "tile-ink text-xl"}`}>{subjectName(s, locale)}</span>
                    <span className={`mt-0.5 block text-[13px] leading-snug ${big ? "max-w-md text-white/75" : "tile-muted line-clamp-2 text-muted"}`}>{t(s.field)}</span>
                    <span className={`mt-2 hidden text-[11px] font-semibold uppercase tracking-[0.16em] sm:block ${big ? "text-gold" : "tile-gold text-gold-deep"}`}>{t(s.stage)}</span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
