import type { Locale } from "./config";
import { MESSAGES } from "@/lib/i18n/messages"; // the alias in next.config.ts matches this exact address
import { fill, type Vars } from "./format";

/**
 * Translation helper. The English sentence is the key, so the code stays readable and a missing translation falls back
 * to English instead of breaking a page. Every literal passed to t(), msg() or t.n() is checked by tests/unit/i18n.test.ts
 * against the dictionaries in ./messages, so nothing ships untranslated by accident.
 *
 *   t("Create free account")                    simple string
 *   t("{n} subjects", { n: 4 })                   placeholders
 *   t.n(count, "{n} subject", "{n} subjects")     plurals (Arabic has dual and few forms, written "one|two|few|many")
 *   msg("Pick what to study")                        marks a string in a module-level constant; call t(value) when rendering
 */
export type { Vars };
export interface Tr {
  (en: string, vars?: Vars): string;
  n: (count: number, one: string, other: string) => string;
  locale: Locale;
}



export function getT(locale: Locale): Tr {
  const table = locale === "en-pk" ? null : MESSAGES[locale];
  const lookup = (en: string) => table?.[en] ?? en;
  const t = ((en: string, vars?: Vars) => fill(lookup(en), vars)) as Tr;
  t.locale = locale;
  t.n = (count, one, other) => {
    const entry = table?.[one];
    if (!entry) return fill(count === 1 ? one : other, { n: count });
    const forms = entry.split("|");
    let form: string;
    if (locale === "ar" && forms.length >= 4) form = count === 1 ? forms[0] : count === 2 ? forms[1] : count >= 3 && count <= 10 ? forms[2] : forms[3];
    else form = count === 1 ? forms[0] : (forms[1] ?? forms[0]);
    return fill(form, { n: count });
  };
  return t;
}

export { intlTag, fmtDate, msg } from "./format";
