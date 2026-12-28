/**
 * The checks on the plain fields of the public forms (name, email, age), kept in one pure file so the browser can stop a wrong
 * character from being typed and the server can check again with the very same rules. The phone number has its own file, phone-countries.ts.
 */

export const NAME_MIN_LETTERS = 2;
export const AGE_MIN = 3;
export const AGE_MAX = 99;
export const AGES_MAX_COUNT = 8;

/** Letters of any language (Latin, Arabic, Urdu and so on), the marks that sit on them, spaces, dots, hyphens and apostrophes. */
export const NAME_ALLOWED = /[^\p{L}\p{M}\s.'’-]/gu;
const NAME_RE = /^[\p{L}\p{M}][\p{L}\p{M}\s.'’-]{1,119}$/u;
const LETTER = /\p{L}/gu;

export const NAME_MESSAGE = "Use letters only in the name, at least 2 of them.";

/** Takes out whatever is not allowed in a name, as it is typed, and never leaves two spaces in a row. */
export const cleanName = (raw: string): string => raw.replace(NAME_ALLOWED, "").replace(/\s{2,}/g, " ");

/** The name as it is saved (spaces tidied), or the reason it cannot be used. */
export function checkName(raw: string): { ok: true; value: string } | { ok: false; message: string } {
  const v = raw.trim().replace(/\s+/g, " ");
  if (!NAME_RE.test(v) || (v.match(LETTER)?.length ?? 0) < NAME_MIN_LETTERS) return { ok: false, message: NAME_MESSAGE };
  return { ok: true, value: v };
}

/**
 * The learner's own name, asked when the lesson is not for the person filling in the form. For one child or adult it is a name like any
 * other; for more than one child it is a short list separated by commas, so commas are allowed there and nowhere else.
 */
export const LEARNER_NAMES_MAX = 8;
const LEARNER_NAMES_ALLOWED = /[^\p{L}\p{M}\s.'’,-]/gu;
export const LEARNER_NAME_ONE_MESSAGE = "Enter one name, or choose More than one child above.";
export const LEARNER_NAMES_MESSAGE = `Use letters only, and separate the names with commas (up to ${LEARNER_NAMES_MAX} names).`;
const LEARNER_NAMES_LONG = "That is too long. Write the first names only.";

export const cleanLearnerName = (raw: string, many: boolean): string =>
  (many ? raw.replace(LEARNER_NAMES_ALLOWED, "").replace(/\s{2,}/g, " ").replace(/,{2,}/g, ",") : cleanName(raw)).slice(0, 120);

/** The learner's name (or the list of children's names) as it is saved, or the reason it cannot be used. An empty box is the caller's to report. */
export function checkLearnerName(raw: string | null | undefined, many: boolean): { ok: true; value: string } | { ok: false; message: string } {
  const t = (raw ?? "").trim();
  if (!many) return /,/.test(t) ? { ok: false, message: LEARNER_NAME_ONE_MESSAGE } : checkName(t);
  const parts = t.split(",").map((p) => p.trim()).filter(Boolean);
  if (parts.length === 0 || parts.length > LEARNER_NAMES_MAX) return { ok: false, message: LEARNER_NAMES_MESSAGE };
  const names: string[] = [];
  for (const p of parts) {
    const r = checkName(p);
    if (!r.ok) return { ok: false, message: LEARNER_NAMES_MESSAGE };
    names.push(r.value);
  }
  const value = names.join(", ");
  return value.length > 120 ? { ok: false, message: LEARNER_NAMES_LONG } : { ok: true, value };
}

/**
 * An address with something before the @, a domain, and a last part of two or more letters. Stricter than the database's own check, which only
 * wants an @ and a dot, so a typo such as "name@gmail" or "name@gmail.c" is caught before it costs a reply that never arrives.
 */
export const EMAIL_RE = /^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?)*\.[A-Za-z][A-Za-z0-9-]*[A-Za-z0-9]$/;
export const EMAIL_MESSAGE = "Enter a valid email address, such as name@example.com.";

/** Spaces have no place in an address, so they are removed as it is typed or pasted. */
export const cleanEmail = (raw: string): string => raw.replace(/\s+/g, "");

export function checkEmail(raw: string): { ok: true; value: string } | { ok: false; message: string } {
  const v = raw.trim();
  return v.length <= 254 && EMAIL_RE.test(v) ? { ok: true, value: v } : { ok: false, message: EMAIL_MESSAGE };
}

/** What may be typed in the age field: digits, and for more than one child also commas and spaces. */
export const cleanAge = (raw: string, many: boolean): string => (many ? raw.replace(/[^0-9, ]/g, "").replace(/\s{2,}/g, " ") : raw.replace(/\D/g, "")).slice(0, many ? 40 : 2);

export const ageHint = (many: boolean): string => (many
  ? `Numbers only, from ${AGE_MIN} to ${AGE_MAX}. Separate the ages with commas.`
  : `A number from ${AGE_MIN} to ${AGE_MAX}.`);

const OUT_OF_RANGE = `An age must be a number from ${AGE_MIN} to ${AGE_MAX}.`;

/** Joins ages the way a person would say them: "9", "9 and 12", "7, 9 and 12". */
const joinAges = (ages: number[]): string => (ages.length < 2 ? String(ages[0] ?? "") : `${ages.slice(0, -1).join(", ")} and ${ages[ages.length - 1]}`);

/**
 * The age, or the ages of several children, as they are saved. Empty is fine (the field is optional). `many` is true when the visitor said
 * the lessons are for more than one child; otherwise one age is expected.
 */
export function checkAges(raw: string | null | undefined, many: boolean): { ok: true; value: string | null } | { ok: false; message: string } {
  const t = (raw ?? "").trim();
  if (!t) return { ok: true, value: null };
  if (/[^0-9,\s]/.test(t)) return { ok: false, message: "Use numbers only for the age." };
  const parts = t.split(/[\s,]+/).filter(Boolean);
  if (!many && parts.length > 1) return { ok: false, message: "Enter one age, or choose More than one child above." };
  if (parts.length > AGES_MAX_COUNT) return { ok: false, message: `Enter up to ${AGES_MAX_COUNT} ages.` };
  const ages = parts.map(Number);
  if (parts.some((p) => p.length > 2) || ages.some((n) => n < AGE_MIN || n > AGE_MAX)) return { ok: false, message: OUT_OF_RANGE };
  return { ok: true, value: joinAges(ages) };
}
