import type { AltTitle } from "@/modules/library/titles";

// The book's name in a second language, set in that language's own script. The outer element follows the page direction so the line
// lines up with the main title; only the text itself is marked right-to-left, so Urdu and Arabic read correctly on the English site.
export function AltTitleText({ alt, className = "" }: { alt: AltTitle | null; className?: string }) {
  if (!alt) return null;
  const font = alt.lang === "ur" ? "urdu" : alt.lang === "ar" ? "arabic-title" : "";
  return (
    <span className={`block ${className}`}>
      <span lang={alt.lang} dir={alt.lang === "en" ? "ltr" : "rtl"} className={font}>{alt.text}</span>
    </span>
  );
}
