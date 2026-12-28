import type { Metadata } from "next";
import { BRAND_NAME, OG_IMAGE } from "@/content/academy/brand";
import { alternatesFor } from "@/lib/seo";
import { defaultLocale } from "@/lib/i18n/config";

/**
 * Page metadata for the academy pages. The title is written out in full (it already says what the page is about), so the site
 * name is not added a second time. Open Graph is repeated here because a page's openGraph replaces the layout's, it does not merge.
 */
export function academyMeta({ path, title, description }: { path: string; title: string; description: string }): Metadata {
  const canonical = alternatesFor(defaultLocale, path).canonical;
  return {
    title: { absolute: title },
    description,
    alternates: { canonical },
    openGraph: {
      type: "website", siteName: BRAND_NAME, locale: "en_US", url: canonical, title, description,
      images: [{ url: OG_IMAGE, width: 1200, height: 630, alt: `${BRAND_NAME}: online Quran and Islamic studies classes` }],
    },
  };
}
