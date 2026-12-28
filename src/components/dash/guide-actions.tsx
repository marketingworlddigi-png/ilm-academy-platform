"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { guideTopicFor, splitAcademyPath } from "@/modules/academy-platform/guide-routes";

/**
 * The buttons at the top right of a dashboard page: whatever the page passes in, plus a "Watch how" link to that page's clip in the
 * guide when it has one. It reads the address, so no page has to be told about the guide, and every page that uses PageHead gets it.
 */
export function GuideActions({ children }: { children?: ReactNode }) {
  const pathname = usePathname();
  const split = splitAcademyPath(pathname);
  const topic = split ? guideTopicFor(split[1]) : null;
  if (!children && !topic) return null;
  return (
    <div className="flex flex-wrap items-center gap-2">
      {children}
      {split && topic && (
        <Link href={`${split[0]}/guide#${topic}`} className="btn btn-ghost inline-flex items-center gap-2 !px-3 !py-1.5 text-[0.85rem]">
          <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="currentColor" aria-hidden="true"><path d="M4 2.5v11l9-5.5z" /></svg>
          Watch how
        </Link>
      )}
    </div>
  );
}
