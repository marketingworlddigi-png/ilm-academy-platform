import { href, type Locale } from "@/lib/i18n/config";
import { getT } from "@/lib/i18n/t";
import { rich } from "@/lib/i18n/rich";
import { Button } from "@/components/ui";
import { PathSlides } from "@/components/path-slides";
import { PHOTOS, type PhotoKey } from "@/content/banners";

/** The pictures that rotate in the "Path" panel, with where each is cropped to (the panel is tall and narrow beside the copy, wide and short on a phone). */
const PATH_PHOTOS: { key: PhotoKey; pos: string }[] = [
  { key: "tafsir", pos: "74% 50%" },
  { key: "ulughBeg", pos: "66% 50%" },
  { key: "quran1697", pos: "50% 50%" },
  { key: "wazirKhan", pos: "50% 60%" },
  { key: "bukhara", pos: "45% 40%" },
];

/**
 * "The path": a dark band with the number of darajat in the library as a large figure, a line about how the course is laid out, and a
 * rotating panel of real photographs of madrasas and manuscripts on the right. `darajat` is the real count from the library, so the
 * caller leaves the band out when there are too few to call a path.
 * Real photographs of the places and the books the course is about: a tafsir manuscript with its margin notes (the classical way a text and
 * its commentary share a page), madrasas, Qur'an and calligraphy. They change slowly (see PathSlides). A full-height panel on the right with a
 * slanted edge and a gold seam along the cut (a band with a slanted lower edge on small screens).
 */
export function PathBand({ locale, darajat }: { locale: Locale; darajat: number }) {
  const t = getT(locale);
  return (
    <section className="khatam relative overflow-clip text-white">
      <figure className="path-art relative m-0 h-64 sm:h-80 lg:absolute lg:inset-y-0 lg:end-0 lg:z-10 lg:h-auto lg:w-[40%]">
        <span aria-hidden="true" className="path-cut path-edge absolute inset-0 bg-gold" />
        <PathSlides
          slides={PATH_PHOTOS.map(({ key, pos }) => {
            const p = PHOTOS[key];
            return { id: p.slug, src: `/images/banners/${p.slug}-1920.webp`, src960: `/images/banners/${p.slug}-960.webp`, w: p.w, h: p.h, bg: p.bg, pos, caption: t(p.caption) };
          })}
          labels={{
            region: t("Photographs of madrasas and manuscripts"),
            pause: t("Pause slideshow"),
            play: t("Play slideshow"),
            choose: t("Choose a slide"),
            slideOf: t("Slide {n} of {total}", { n: "{n}", total: "{total}" }),
          }}
        />
      </figure>
      <div className="relative mx-auto max-w-6xl px-5 pb-16 pt-10 lg:py-24">
        <div className="path-copy grid items-center gap-x-12 gap-y-2 lg:grid-cols-[auto_minmax(0,1fr)]">
          <div aria-hidden="true" className="m-par"><p className="gold-shimmer font-display text-[clamp(7.5rem,15vw,12rem)] leading-[0.8]">{darajat}</p></div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.3em] text-gold">{t("The path")}</p>
            <h2 className="m-focus mt-3 max-w-xl text-4xl sm:text-5xl xl:text-6xl"><span className="sr-only">{darajat} </span>{rich(t("darajat, one syllabus, *every book in its place.*"), "text-gold")}</h2>
            <p className="mt-5 max-w-xl text-lg leading-relaxed text-white/75">{t("In the library, the Darse Nizami is laid out year by year, from the first year to Daura-e-Hadith. Each darja lists its subjects, and each subject its books.")}</p>
            <div className="mt-8"><Button href={href(locale, "/library")} variant="gold" size="lg">{t("Explore the library")}</Button></div>
          </div>
        </div>
      </div>
    </section>
  );
}
