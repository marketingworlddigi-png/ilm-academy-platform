import type { Locale } from "@/lib/i18n/config";
import { getT } from "@/lib/i18n/t";
import { HERO_PHOTOS, PHOTOS } from "@/content/banners";
import { HeroSlider, type HeroSlide } from "./hero-slider";

/** The arched photo slider in the home page hero. Resolves the captions into the visitor's language on the server. Photo credits live on the /photo-credits page. */
export function HeroGallery({ locale }: { locale: Locale }) {
  const t = getT(locale);
  const slides: HeroSlide[] = HERO_PHOTOS.map((key, i) => {
    const p = PHOTOS[key];
    return {
      id: `hero-${i}`,
      src: `/images/banners/${p.slug}-1920.webp`,
      src960: `/images/banners/${p.slug}-960.webp`,
      w: p.w,
      h: p.h,
      bg: p.bg,
      win: p.win,
      caption: t(p.caption),
    };
  });
  return (
    <HeroSlider
      label={t("Photographs of madrasas and manuscripts")}
      slides={slides}
      labels={{
        choose: t("Choose a slide"),
        slideOf: t("Slide {n} of {total}", { n: "{n}", total: "{total}" }),
      }}
    />
  );
}
