import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Keep the config minimal so the app stays portable (Cloudflare Workers today, VPS later).
  poweredByHeader: false,
  images: { unoptimized: true }, // Workers has no sharp; use Cloudflare Images/R2 transforms later.
  // The branding form posts a logo and a cover of up to 2 MB each; the default 1 MB form limit would reject them before our own check runs.
  experimental: { serverActions: { bodySizeLimit: "5mb" } },
  // The Cloudflare build is started with DROP_TRANSLATIONS=1: the academy site is English only, and the Urdu and Arabic dictionary is
  // otherwise compiled into the Worker three times (about 90 KiB of the 3 MiB the free plan allows). Platform builds must not set it.
  ...(process.env.DROP_TRANSLATIONS === "1"
    ? { turbopack: { resolveAlias: { "@/lib/i18n/messages": "./src/lib/i18n/messages-none.ts" } } }
    : {}),
};

export default nextConfig;

import("@opennextjs/cloudflare").then((m) => m.initOpenNextCloudflareForDev());
