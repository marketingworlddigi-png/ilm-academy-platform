import { href, type Locale } from "@/lib/i18n/config";
import { getT } from "@/lib/i18n/t";
import { rich } from "@/lib/i18n/rich";
import { BANNER_SETS, PHOTOS, type BannerSet } from "@/content/banners";
import { BannerSlider, type BannerSlide } from "./banner-slider";

/**
 * A sliding photo banner. Resolves the copy for one slide set into the visitor's language on the server and hands the
 * client component only plain strings and elements. "wide" runs edge to edge; "compact" is a framed block inside a page column.
 */
export function BannerSection({ locale, set, size = "wide" }: { locale: Locale; set: BannerSet; size?: "wide" | "compact" }) {
  const t = getT(locale);
  const slides: BannerSlide[] = BANNER_SETS[set].map((s, i) => {
    const p = PHOTOS[s.photo];
    return {
      id: `${set}-${i}`,
      tab: t(s.tab),
      title: rich(t(s.title)),
      text: t(s.text),
      cta: { label: t(s.cta), href: href(locale, s.to) },
      photo: {
        src: `/images/banners/${p.slug}-1920.webp`,
        src960: `/images/banners/${p.slug}-960.webp`,
        w: p.w,
        h: p.h,
        bg: p.bg,
        pos: p.pos,
        win: p.win,
      },
    };
  });

  return (
    <BannerSlider
      size={size}
      label={t("Ilm Academy highlights")}
      slides={slides}
      labels={{
        choose: t("Choose a slide"),
        slideOf: t("Slide {n} of {total}", { n: "{n}", total: "{total}" }),
      }}
    />
  );
}
