import { NextResponse, type NextRequest } from "next/server";
import { defaultLocale, href, isLocale } from "@/lib/i18n/config";
import { getSessionUser } from "@/lib/auth/session";
import { loginUrl } from "@/lib/auth/return-path";
import { finishPendingQuick, quickDestination } from "@/modules/admission/quick-finish";

// Where someone lands after confirming the email they used for quick admission, or after signing in for the first time:
// it places them in the course they chose (enrols them, or sends their application) and opens the result. With nothing waiting it
// simply opens My account. Calling it again is harmless, because the note is cleared once it has been done.
export async function GET(req: NextRequest, ctx: { params: Promise<{ locale: string }> }) {
  const { locale } = await ctx.params;
  const l = isLocale(locale) ? locale : defaultLocale;
  const { supabase, user } = await getSessionUser();
  if (!user) return NextResponse.redirect(new URL(loginUrl(l, href(l, "/quick-admission/finish")), req.url));
  const result = await finishPendingQuick(supabase);
  return NextResponse.redirect(new URL(quickDestination(l, result), req.url));
}
