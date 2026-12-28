import type { MetadataRoute } from "next";
import { absoluteUrl } from "@/lib/site";
import { AI_CRAWLERS, disallowedPaths } from "@/lib/seo";

export default function robots(): MetadataRoute.Robots {
  const disallow = disallowedPaths();
  return {
    rules: [
      { userAgent: "*", allow: "/", disallow },
      { userAgent: [...AI_CRAWLERS], allow: "/", disallow },
    ],
    sitemap: absoluteUrl("/sitemap.xml"),
  };
}
