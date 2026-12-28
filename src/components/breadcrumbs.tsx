import Link from "next/link";
import { absoluteUrl } from "@/lib/site";
import { JsonLd } from "./json-ld";
import { isLocale, defaultLocale } from "@/lib/i18n/config";
import { getT } from "@/lib/i18n/t";

export type Crumb = { label: string; path: string };

/** Visible trail plus BreadcrumbList structured data. The last crumb is the current page and is not a link. */
export function Breadcrumbs({ crumbs, tone = "light" }: { crumbs: Crumb[]; tone?: "light" | "dark" }) {
  // The locale is the first path segment of every crumb, so call sites do not need to pass it separately.
  const seg = crumbs[0]?.path.split("/")[1] ?? "";
  const t = getT(isLocale(seg) ? seg : defaultLocale);
  return (
    <>
      <nav aria-label={t("Breadcrumb")} className={`text-sm ${tone === "dark" ? "text-white/65" : "text-muted"}`}>
        <ol className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
          {crumbs.map((c, i) => (
            <li key={c.path} className="flex items-center gap-1.5">
              {i < crumbs.length - 1
                ? <Link className={`rounded-sm underline-offset-4 transition-colors hover:underline ${tone === "dark" ? "hover:text-white" : "hover:text-ink"}`} href={c.path}>{c.label}</Link>
                : <span aria-current="page" className={tone === "dark" ? "font-medium text-white" : "font-medium text-ink"}>{c.label}</span>}
              {i < crumbs.length - 1 && (
                <svg aria-hidden="true" width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className="rtl:-scale-x-100 opacity-60"><path d="M5.2 3l4 4-4 4" /></svg>
              )}
            </li>
          ))}
        </ol>
      </nav>
      <JsonLd data={{
        "@context": "https://schema.org", "@type": "BreadcrumbList",
        itemListElement: crumbs.map((c, i) => ({ "@type": "ListItem", position: i + 1, name: c.label, item: absoluteUrl(c.path) })),
      }} />
    </>
  );
}
