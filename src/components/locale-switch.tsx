"use client";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Suspense } from "react";

type Lang = { code: string; label: string };

/** Swap the leading locale segment, so the reader stays on the same page in the new language. */
function retarget(pathname: string, code: string, search: string) {
  const rest = pathname.split("/").slice(2).join("/");
  return `/${code}${rest ? `/${rest}` : ""}${search}`;
}

function Links({ langs, current, variant, onPick }: { langs: Lang[]; current: string; variant: "bar" | "pills"; onPick?: () => void }) {
  const pathname = usePathname() ?? `/${current}`;
  const q = useSearchParams()?.toString();
  const search = q ? `?${q}` : "";
  return (
    <>
      {langs.map((l) => {
        const active = l.code === current;
        const cls = variant === "bar"
          ? active ? "font-bold text-gold" : "text-white/80 hover:text-white"
          : `block rounded-full border px-4 py-2 text-sm ${active ? "border-primary bg-primary font-bold text-white" : "border-line text-muted"}`;
        return (
          <li key={l.code}>
            <Link href={retarget(pathname, l.code, search)} hrefLang={l.code} lang={l.code} aria-current={active ? "true" : undefined} className={cls} onClick={onPick}>{l.label}</Link>
          </li>
        );
      })}
    </>
  );
}

// useSearchParams needs a Suspense boundary on statically rendered pages; the fallback links simply drop the query string.
export function LocaleSwitch({ langs, current, variant = "bar", label, onPick }: { langs: Lang[]; current: string; variant?: "bar" | "pills"; label: string; onPick?: () => void }) {
  const cls = variant === "bar" ? "ms-auto flex items-center gap-4" : "mt-4 flex flex-wrap gap-2";
  const fallback = langs.map((l) => (
    <li key={l.code}><Link href={`/${l.code}`} hrefLang={l.code} lang={l.code} className={variant === "bar" ? (l.code === current ? "font-bold text-gold" : "text-white/80") : "block rounded-full border border-line px-4 py-2 text-sm text-muted"}>{l.label}</Link></li>
  ));
  return (
    <ul className={cls} aria-label={label}>
      <Suspense fallback={fallback}><Links langs={langs} current={current} variant={variant} onPick={onPick} /></Suspense>
    </ul>
  );
}
