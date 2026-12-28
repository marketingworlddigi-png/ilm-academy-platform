import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { safeNextPath } from "@/lib/auth/safe-next";
import { readEmailLink } from "@/lib/auth/email-link";
import { claimWaitingPlaces } from "@/modules/academy-platform/preregistration";

export async function GET(req: NextRequest) {
  const { searchParams, origin } = new URL(req.url);
  const link = readEmailLink(searchParams);
  const safeNext = safeNextPath(searchParams.get("next"));
  if (link.kind !== "none") {
    const supabase = await createClient();
    const { error } = link.kind === "token"
      ? await supabase.auth.verifyOtp({ type: link.type, token_hash: link.tokenHash })
      : await supabase.auth.exchangeCodeForSession(link.code);
    if (!error) {
      // The moment a listed student confirms their email, the places an academy kept for them are applied.
      await claimWaitingPlaces(supabase);
      return NextResponse.redirect(`${origin}${safeNext}`);
    }
  }
  return NextResponse.redirect(`${origin}/en-pk/login?error=${encodeURIComponent("That confirmation link is invalid or expired.")}`);
}
