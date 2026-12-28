import { NextResponse, type NextRequest } from "next/server";
import { defaultLocale, href, isLocale } from "@/lib/i18n/config";
import { getSessionUser } from "@/lib/auth/session";
import { loginUrl } from "@/lib/auth/return-path";
import { finishPendingAcademy } from "@/modules/academy-platform/pending";

// Where someone lands after confirming the email they registered an academy with, or after signing in for the first time:
// it creates the academy they asked for and opens its dashboard. With nothing pending it simply opens "My academies".
// Calling it again is harmless.
export async function GET(req: NextRequest, ctx: { params: Promise<{ locale: string }> }) {
  const { locale } = await ctx.params;
  const l = isLocale(locale) ? locale : defaultLocale;
  const go = (path: string, flash?: ["error" | "notice" | "welcome", string]) =>
    NextResponse.redirect(new URL(`${path}${flash ? `?${flash[0]}=${encodeURIComponent(flash[1])}` : ""}`, req.url));

  const { supabase, user } = await getSessionUser();
  if (!user) return go(loginUrl(l, href(l, "/academy/register/finish")));

  const done = await finishPendingAcademy(supabase);
  if (done.state === "done") {
    return go(href(l, `/academy/${done.slug}`), ["welcome", "1"]);
  }
  if (done.state === "failed") return go(href(l, "/academy/register"), ["error", done.error]);
  return go(href(l, "/academy"));
}
