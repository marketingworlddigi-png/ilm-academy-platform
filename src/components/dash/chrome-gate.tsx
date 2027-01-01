"use client";
import type { ReactNode } from "react";
import { usePathname } from "next/navigation";
import { isLocale } from "@/lib/i18n/config";

/**
 * Hides the public site's header and footer on the pages that bring their own: the platform admin, an academy's dashboard, printable receipts,
 * and an academy's public page, and on a certificate (the sheet is the page, and prints alone). Everything else (home, library, courses, sign-in, My academies, Register an academy) keeps them.
 * Path shape: /{locale}/{area}/{slug}/... (the academy site's English pages have no locale at the front: /{area}/{slug}/...)
 */
export function chromeHidden(pathname: string): boolean {
  const all = pathname.split("/").filter(Boolean);
  const seg = isLocale(all[0] ?? "") ? all.slice(1) : all;
  const area = seg[0];
  if (area === "admin" || area === "a" || area === "receipt" || area === "print" || area === "certificates") return true;
  // The student's area and the teacher's classes bring their own side menu.
  if (area === "learn" || area === "my-classes") return true;
  return area === "academy" && seg.length >= 2 && seg[1] !== "register";
}

export function ChromeGate({ children }: { children: ReactNode }) {
  const pathname = usePathname() ?? "";
  return chromeHidden(pathname) ? null : <>{children}</>;
}
