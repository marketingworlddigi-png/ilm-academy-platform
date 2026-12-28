import { msg } from "@/lib/i18n/format";

// The answers an academy gives about itself at registration (migration 28). Each list is [stored code, English label]. The codes are
// what the database stores and checks; the labels go through msg() so the public pages can show them in Urdu and Arabic.
// This file has no server-only code, so the sign-up form, the schemas, the dashboard and the storefront can all read it.

export type Option = readonly [value: string, label: string];

export const ACADEMY_TYPES = [
  ["madrasa", msg("Madrasa")],
  ["institute", msg("Islamic institute")],
  ["individual", msg("Individual teacher or Qari")],
  ["online", msg("Online academy")],
  ["mosque", msg("Mosque or community programme")],
  ["other", msg("Other")],
] as const satisfies readonly Option[];

export const SUBJECT_OPTIONS = [
  ["quran", msg("Qur'an and Tajweed")],
  ["hifz", msg("Hifz")],
  ["arabic", msg("Arabic")],
  ["hadith", msg("Hadith")],
  ["fiqh", msg("Fiqh")],
  ["darse_nizami", msg("Darse Nizami")],
  ["aqeedah_seerah", msg("Aqeedah and Seerah")],
  ["kids", msg("Kids' Islamic studies")],
  ["other", msg("Other")],
] as const satisfies readonly Option[];

export const BOARDS = [
  ["wifaq", msg("Wifaq-ul-Madaris")],
  ["tanzeem", msg("Tanzeem-ul-Madaris")],
  ["rabita", msg("Rabita-ul-Madaris")],
  ["independent", msg("Independent")],
  ["other", msg("Other")],
] as const satisfies readonly Option[];

export const AUDIENCES = [
  ["brothers", msg("Brothers")],
  ["sisters", msg("Sisters")],
  ["children", msg("Children")],
] as const satisfies readonly Option[];

export const TEACHING_MODES = [
  ["live_online", msg("Live online")],
  ["recorded", msg("Recorded lessons")],
  ["in_person", msg("In person")],
] as const satisfies readonly Option[];

export const TEACHING_LANGUAGES = [
  ["ur", msg("Urdu")],
  ["en", msg("English")],
  ["ar", msg("Arabic")],
  ["ps", msg("Pashto")],
  ["sd", msg("Sindhi")],
  ["pa", msg("Punjabi")],
] as const satisfies readonly Option[];

export const STUDENT_RANGES = [
  ["1-25", msg("Up to 25 students")],
  ["26-100", msg("26 to 100 students")],
  ["101-500", msg("101 to 500 students")],
  ["500+", msg("More than 500 students")],
] as const satisfies readonly Option[];

export const TEACHER_RANGES = [
  ["1", msg("Just me")],
  ["2-5", msg("2 to 5 teachers")],
  ["6-20", msg("6 to 20 teachers")],
  ["20+", msg("More than 20 teachers")],
] as const satisfies readonly Option[];

export const OWNER_ROLES = [
  ["owner", msg("Owner or founder")],
  ["principal", msg("Principal or head")],
  ["teacher", msg("Teacher")],
  ["admin", msg("Administrator")],
] as const satisfies readonly Option[];

export const REFERRAL_SOURCES = [
  ["search", msg("Searching online")],
  ["social", msg("Social media")],
  ["friend", msg("A friend or colleague")],
  ["event", msg("An event or institute")],
  ["other", msg("Other")],
] as const satisfies readonly Option[];

/** The stored codes of a list, for validation. */
export const valuesOf = (list: readonly Option[]) => list.map((o) => o[0]) as [string, ...string[]];

export const ESTABLISHED_MIN = 1900;

/**
 * Everything the registration form asks about the academy besides its name, web address and contact details.
 * Empty answers are null (single choices) or empty arrays (multiple choices): never undefined, so callers need no guards.
 */
export type AcademyProfile = {
  academy_type: string | null;
  subjects: string[];
  board: string | null;
  audience: string[];
  teaching_modes: string[];
  languages: string[];
  established_year: number | null;
  student_range: string | null;
  teacher_range: string | null;
  owner_role: string | null;
  referral_source: string | null;
};

export const EMPTY_PROFILE: AcademyProfile = {
  academy_type: null, subjects: [], board: null, audience: [], teaching_modes: [], languages: [],
  established_year: null, student_range: null, teacher_range: null, owner_role: null, referral_source: null,
};

/** One code from a list, or null if the value is anything else. Also used for the student's background answers. */
export const pickOne = (list: readonly Option[], v: unknown): string | null => (typeof v === "string" && list.some((o) => o[0] === v) ? v : null);
/** The codes of a list that appear in the value, in the order of the list. Anything not on the list is dropped. */
export const pickMany = (list: readonly Option[], v: unknown): string[] =>
  Array.isArray(v) ? list.map((o) => o[0] as string).filter((code) => v.includes(code)) : [];

/**
 * Reads untrusted data (account metadata, or a database row from before migration 28) into a clean profile: anything that is not
 * on the lists is dropped, and the order follows the lists. The database re-checks every value; this only keeps the pages tidy.
 */
export function cleanProfile(raw: unknown): AcademyProfile {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const year = typeof r.established_year === "number" ? r.established_year : Number(r.established_year);
  return {
    academy_type: pickOne(ACADEMY_TYPES, r.academy_type),
    subjects: pickMany(SUBJECT_OPTIONS, r.subjects),
    board: pickOne(BOARDS, r.board),
    audience: pickMany(AUDIENCES, r.audience),
    teaching_modes: pickMany(TEACHING_MODES, r.teaching_modes),
    languages: pickMany(TEACHING_LANGUAGES, r.languages),
    established_year: Number.isInteger(year) && year >= ESTABLISHED_MIN && year <= new Date().getFullYear() ? year : null,
    student_range: pickOne(STUDENT_RANGES, r.student_range),
    teacher_range: pickOne(TEACHER_RANGES, r.teacher_range),
    owner_role: pickOne(OWNER_ROLES, r.owner_role),
    referral_source: pickOne(REFERRAL_SOURCES, r.referral_source),
  };
}

/** The label for a stored code, or the code itself if it is not on the list (so nothing is ever silently blank). */
export const labelOf = (list: readonly Option[], value: string | null | undefined): string | null =>
  value ? (list.find((o) => o[0] === value)?.[1] ?? value) : null;

export const labelsOf = (list: readonly Option[], values: readonly string[] | null | undefined): string[] =>
  (values ?? []).map((v) => labelOf(list, v)).filter((l): l is string => !!l);

/** Whether an academy has given any of these answers (older academies have none, and the pages then show nothing). */
export const hasProfile = (p: AcademyProfile) =>
  !!(p.academy_type || p.board || p.established_year || p.student_range || p.teacher_range || p.subjects.length || p.audience.length || p.teaching_modes.length || p.languages.length);
