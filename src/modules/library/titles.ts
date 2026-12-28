// A book can carry its name in English, Urdu and Arabic. The site shows the name in the visitor's language as the main title and the
// name in another language beside it, so a book reads under both names whichever language the page is in.

export type TitleSet = { title: string; title_ur: string | null; title_ar: string | null };
export type AltTitle = { text: string; lang: "en" | "ur" | "ar" };

const clean = (s: string | null | undefined) => (s ?? "").trim();

/** The title in the visitor's language: Urdu on the Urdu site and Arabic on the Arabic site when set, otherwise the English one. */
export function titleOf(b: TitleSet, locale: string): string {
  return (locale === "ur-pk" ? clean(b.title_ur) : locale === "ar" ? clean(b.title_ar) : "") || b.title;
}

/** The title to show next to the main one: the first other-language name that exists and differs from it, or null. */
export function altTitle(b: TitleSet, locale: string): AltTitle | null {
  const main = titleOf(b, locale);
  const order: AltTitle[] =
    locale === "ur-pk" ? [{ text: b.title, lang: "en" }, { text: clean(b.title_ar), lang: "ar" }]
    : locale === "ar" ? [{ text: clean(b.title_ur), lang: "ur" }, { text: b.title, lang: "en" }]
    : [{ text: clean(b.title_ur), lang: "ur" }, { text: clean(b.title_ar), lang: "ar" }];
  return order.find((c) => c.text && c.text !== main) ?? null;
}
