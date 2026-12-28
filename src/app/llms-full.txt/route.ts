import { buildLlmsFullTxt } from "@/lib/llms";
import { siteCoursesForRoute } from "@/lib/site-courses-live";

// Read on each request (the CDN keeps a copy for an hour) so a course the owner publishes shows up here without a new deploy.
export const dynamic = "force-dynamic";

export async function GET() {
  return new Response(buildLlmsFullTxt(await siteCoursesForRoute()), { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "public, max-age=900, s-maxage=3600" } });
}
