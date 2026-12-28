import { defaultLocale, isLocale } from "@/lib/i18n/config";
import { createPublicClient } from "@/lib/supabase/public";
import { buildAppManifest, type AppAcademy } from "@/modules/academy-platform/app-manifest";

// The web app manifest of one academy, so a student can add that academy (not the platform) to their home screen.
// It reads only what the academy's public page already shows, through the same function.
export async function GET(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const asked = new URL(req.url).searchParams.get("l") ?? "";
  const locale = isLocale(asked) ? asked : defaultLocale;
  if (!/^[a-z0-9][a-z0-9-]{1,59}$/.test(slug)) return Response.json({ error: "Not found" }, { status: 404, headers: { "Cache-Control": "public, max-age=60" } });

  const { data } = await createPublicClient().rpc("academy_storefront", { p_slug: slug });
  const academy = data as (AppAcademy & { id?: string }) | null;
  if (!academy?.slug) return Response.json({ error: "Not found" }, { status: 404, headers: { "Cache-Control": "public, max-age=60" } });

  return new Response(JSON.stringify(buildAppManifest(academy, locale)), {
    headers: { "Content-Type": "application/manifest+json; charset=utf-8", "Cache-Control": "public, max-age=300, s-maxage=300" },
  });
}
