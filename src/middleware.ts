import { NextResponse, type NextRequest } from "next/server";
import { defaultLocale, isLocale } from "@/lib/i18n/config";
import { indexingAllowed, isAcademyMode, platformIndexingAllowed } from "@/lib/site-mode";
import { academyRoute, internalPathOf, isPrivatePath } from "@/lib/site-routes";
import { isStaffPath, staffLoginFor } from "@/lib/auth/staff";
import { refreshSession, refreshSessionUser } from "@/lib/supabase/middleware";
import { createHostResolver } from "@/modules/academy-platform/domain-lookup";
import { platformHostOf, routeCustomHost } from "@/modules/academy-platform/domains";

// Paths that must not be locale-prefixed.
const BYPASS = /^\/(_next|api|auth|favicon\.ico|robots\.txt|sitemap|.*\.[a-z0-9]+$)/i;

// An academy can serve its page on an address of its own (learn.theiracademy.com). Requests on the platform's own hosts never cost a lookup.
const resolveHost = createHostResolver({
  supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL,
  publishableKey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  platformHost: platformHostOf(process.env.NEXT_PUBLIC_SITE_URL),
});

// Private areas must never be indexed.
const LESSONS = /^\/[^/]+\/courses\/[^/]+\/[^/]+\/lessons(\/|$)/;
const PRIVATE = /^\/[^/]+\/(account|admin|login|signup|forgot-password|reset-password|checkout|pay|academy|apply|invite|join)(\/|$)/;

/**
 * Whether a page (given as its locale-folder path) must carry the noindex header.
 * Academy mode: everything until the owner launches (ALLOW_INDEXING=1 with a real site address); after that the signed-in areas only.
 * Platform mode: everything, unless the owner has switched platform indexing on (see site-mode.ts).
 */
function noindexFor(internal: string): boolean {
  if (LESSONS.test(internal) || PRIVATE.test(internal)) return true;
  if (isAcademyMode()) return !indexingAllowed() || isPrivatePath(internal.split("/").filter(Boolean).slice(1));
  return !platformIndexingAllowed();
}

const withRobots = (res: NextResponse, internal: string) => {
  if (noindexFor(internal)) res.headers.set("X-Robots-Tag", "noindex, nofollow");
  return res;
};

/**
 * The owner's and the academy's dashboards have their own sign-in (/admin/login). A signed-out visitor who opens one is sent there and
 * brought back afterwards. Only for reading a page (GET, HEAD): a server action posts to the page it belongs to and must reach it.
 * Everything else only refreshes the session cookie. The pages still check who the person is; this is the front door, not the lock.
 */
async function refreshOrSendToStaffLogin(req: NextRequest, res: NextResponse, pathname: string) {
  if ((req.method !== "GET" && req.method !== "HEAD") || !isStaffPath(pathname)) return refreshSession(req, res);
  const { user } = await refreshSessionUser(req, res);
  if (user) return res;
  const out = NextResponse.redirect(new URL(staffLoginFor(req.nextUrl), req.nextUrl.href));
  out.headers.set("X-Robots-Tag", "noindex, nofollow");
  return out;
}

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (BYPASS.test(pathname)) return NextResponse.next();

  const academy = await resolveHost(req.headers.get("host"));
  if (academy) {
    const route = routeCustomHost(pathname, academy);
    if (route.kind !== "pass") {
      const to = req.nextUrl.clone();
      to.pathname = route.to;
      return route.kind === "redirect" ? NextResponse.redirect(to, 308) : refreshSession(req, NextResponse.rewrite(to));
    }
  }

  if (isAcademyMode()) {
    const route = academyRoute(pathname);
    const to = req.nextUrl.clone();
    if (route.kind === "redirect") {
      to.pathname = route.to;
      return NextResponse.redirect(to, 308);
    }
    if (route.kind === "hidden") {
      // A page that is switched off does not exist: a real 404, not a redirect, so nothing points search engines at it.
      to.pathname = `/${defaultLocale}/not-here`;
      const res = NextResponse.rewrite(to, { status: 404 });
      res.headers.set("X-Robots-Tag", "noindex, nofollow");
      return res;
    }
    if (route.kind === "rewrite") {
      to.pathname = route.to;
      return refreshOrSendToStaffLogin(req, withRobots(NextResponse.rewrite(to), route.to), pathname);
    }
    return refreshOrSendToStaffLogin(req, withRobots(NextResponse.next(), internalPathOf(pathname)), pathname);
  }

  const first = pathname.split("/")[1] ?? "";
  if (isLocale(first)) return refreshSession(req, withRobots(NextResponse.next(), pathname));

  // Stable URL per language: always redirect to an explicit locale prefix (never IP-based).
  const url = req.nextUrl.clone();
  url.pathname = `/${defaultLocale}${pathname === "/" ? "" : pathname}`;
  return NextResponse.redirect(url, 308);
}

export const config = { matcher: ["/((?!_next/static|_next/image).*)"] };
