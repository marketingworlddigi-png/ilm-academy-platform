import type { MetadataRoute } from "next";
import { SITE_DESCRIPTION, SITE_NAME } from "@/lib/schema";
import { defaultLocale, href } from "@/lib/i18n/config";
import { isAcademyMode } from "@/lib/site-mode";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: SITE_NAME, short_name: SITE_NAME, description: SITE_DESCRIPTION,
    start_url: href(defaultLocale), scope: "/", display: "standalone", lang: isAcademyMode() ? "en" : "en-PK",
    background_color: "#fbf3e8", theme_color: "#08323f",
    icons: [{ src: "/logo.png", sizes: "512x512", type: "image/png", purpose: "any" }],
  };
}
