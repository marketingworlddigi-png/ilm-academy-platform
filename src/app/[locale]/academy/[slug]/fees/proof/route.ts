import { notFound } from "next/navigation";
import { isLocale } from "@/lib/i18n/config";
import { requireScope } from "@/modules/academy-platform/data";
import { proofUrl } from "@/modules/academy-platform/fees";

export const dynamic = "force-dynamic";

/** Sends fee staff to a short-lived link for one payment screenshot. The storage policy also checks the fees scope, this just keeps the link tidy. */
export async function GET(req: Request, ctx: RouteContext<"/[locale]/academy/[slug]/fees/proof">) {
  const { locale, slug } = await ctx.params;
  if (!isLocale(locale)) notFound();
  const { academy } = await requireScope(locale, slug, "fees");
  const path = new URL(req.url).searchParams.get("path") ?? "";
  if (!path.startsWith(`${academy.id}/`) || path.includes("..") || path.length > 300) return new Response("Not found", { status: 404 });
  const url = await proofUrl(path);
  if (!url) return new Response("This screenshot could not be opened.", { status: 404 });
  return new Response(null, { status: 302, headers: { location: url, "cache-control": "private, no-store", "x-robots-tag": "noindex" } });
}
