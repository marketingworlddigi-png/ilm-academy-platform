import { msg } from "@/lib/i18n/format";
import { isAcademyMode } from "@/lib/site-mode";
import {
  REFERRAL_SOURCES, SUBJECT_OPTIONS, TEACHING_LANGUAGES, TEACHING_MODES, labelOf, labelsOf, pickMany, pickOne, type Option,
} from "@/modules/academy-platform/profile-options";

// The optional "Your background" answers on the student sign-up form (migration 29). Each list is [stored code, English label]: the
// codes are what the database stores and checks, the labels go through msg() so the form can show them in Urdu and Arabic.
// No server-only code here, so the sign-up form, the account page, the admin page and the tests can all read it.

// Three answers name the Darse Nizami. The stored codes never change; the academy's own site words them without that name,
// because its students are not asked about one syllabus. (Two separate msg() calls each, so both wordings are translated.)
const DARSE_SOME_YEARS = isAcademyMode() ? msg("Some years of madrasa study") : msg("Some years of the Darse Nizami");
const DARSE_COMPLETED = isAcademyMode() ? msg("Completed a full madrasa course (Alim or Alimah)") : msg("Completed the Darse Nizami (Alim or Alimah)");
const DARSE_GOAL = isAcademyMode() ? msg("Complete a full course of Islamic studies") : msg("Complete the Darse Nizami");

export const EDUCATION_LEVELS = [
  ["none", msg("No formal schooling")],
  ["below_matric", msg("Below Matric")],
  ["matric", msg("Matric or O-level")],
  ["intermediate", msg("Intermediate or A-level")],
  ["diploma", msg("Diploma or vocational")],
  ["bachelors", msg("Bachelor's degree")],
  ["postgraduate", msg("Master's degree or higher")],
] as const satisfies readonly Option[];

export const OCCUPATIONS = [
  ["school_student", msg("School student")],
  ["university_student", msg("College or university student")],
  ["madrasa_student", msg("Madrasa student")],
  ["employed", msg("Employed")],
  ["self_employed", msg("Business or self-employed")],
  ["homemaker", msg("Homemaker")],
  ["other", msg("Other")],
] as const satisfies readonly Option[];

/** Ordered roughly from least to most: "choose the highest you have reached". */
export const ISLAMIC_EDUCATION = [
  ["none", msg("None yet")],
  ["nazra", msg("Qur'an reading (Nazra)")],
  ["tajweed_arabic", msg("Tajweed or basic Arabic")],
  ["hifz", msg("Hifz (partly or fully)")],
  ["darse_partial", DARSE_SOME_YEARS],
  ["darse_complete", DARSE_COMPLETED],
  ["higher", msg("Takhassus or higher Islamic studies")],
  ["other", msg("Other")],
] as const satisfies readonly Option[];

export const STUDY_GOALS = [
  ["understand_faith", msg("Understand my faith better")],
  ["complete_darse", DARSE_GOAL],
  ["board_exam", msg("Prepare for a board exam")],
  ["become_teacher", msg("Become a teacher, imam or scholar")],
  ["revise", msg("Revise what I studied before")],
] as const satisfies readonly Option[];

export const AVAILABILITY = [
  ["morning", msg("Morning")],
  ["afternoon", msg("Afternoon")],
  ["evening", msg("Evening")],
  ["night", msg("Late night")],
  ["weekends", msg("Weekends")],
] as const satisfies readonly Option[];

/** Bands, not a date of birth: enough to tell a child from an adult learner, and nothing more precise than that. */
export const AGE_GROUPS = [
  ["under_18", msg("Under 18")],
  ["18_24", msg("18 to 24")],
  ["25_34", msg("25 to 34")],
  ["35_49", msg("35 to 49")],
  ["50_plus", msg("50 or older")],
] as const satisfies readonly Option[];

// The same lists the academies use, so what a student wants to study matches what an academy teaches.
export const INTEREST_OPTIONS = SUBJECT_OPTIONS;
export const STUDY_MODE_OPTIONS = TEACHING_MODES;
export const STUDY_LANGUAGE_OPTIONS = TEACHING_LANGUAGES;
export const STUDENT_REFERRALS = REFERRAL_SOURCES;

export const CITY_MIN = 2;
export const CITY_MAX = 80;

export type StudentProfile = {
  education_level: string | null;
  occupation: string | null;
  islamic_education: string | null;
  study_goal: string | null;
  interests: string[];
  study_modes: string[];
  study_languages: string[];
  availability: string[];
  age_group: string | null;
  city: string | null;
  referral_source: string | null;
};

export const EMPTY_STUDENT_PROFILE: StudentProfile = {
  education_level: null, occupation: null, islamic_education: null, study_goal: null, interests: [], study_modes: [],
  study_languages: [], availability: [], age_group: null, city: null, referral_source: null,
};

/** The profile columns these answers live in (migration 29), for a select. */
export const STUDENT_COLUMNS = Object.keys(EMPTY_STUDENT_PROFILE).join(", ");

const cleanCity = (v: unknown): string | null => {
  const s = typeof v === "string" ? v.trim() : "";
  return s.length >= CITY_MIN && s.length <= CITY_MAX ? s : null;
};

/** Reads untrusted data (account metadata, or a profile row) into a clean profile: whatever is not on the lists is dropped. */
export function cleanStudentProfile(raw: unknown): StudentProfile {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  return {
    education_level: pickOne(EDUCATION_LEVELS, r.education_level),
    occupation: pickOne(OCCUPATIONS, r.occupation),
    islamic_education: pickOne(ISLAMIC_EDUCATION, r.islamic_education),
    study_goal: pickOne(STUDY_GOALS, r.study_goal),
    interests: pickMany(INTEREST_OPTIONS, r.interests),
    study_modes: pickMany(STUDY_MODE_OPTIONS, r.study_modes),
    study_languages: pickMany(STUDY_LANGUAGE_OPTIONS, r.study_languages),
    availability: pickMany(AVAILABILITY, r.availability),
    age_group: pickOne(AGE_GROUPS, r.age_group),
    city: cleanCity(r.city),
    referral_source: pickOne(STUDENT_REFERRALS, r.referral_source),
  };
}

/** Whether the student has answered anything here (many accounts have not, and pages then show nothing). */
export const hasStudentProfile = (p: StudentProfile) =>
  !!(p.education_level || p.occupation || p.islamic_education || p.study_goal || p.age_group || p.city || p.referral_source
    || p.interests.length || p.study_modes.length || p.study_languages.length || p.availability.length);

/** What goes into the sign-up request's metadata: only what was answered, so an empty form adds nothing. */
export function studentMetadata(p: StudentProfile): Record<string, string | string[]> {
  const out: Record<string, string | string[]> = {};
  for (const [k, v] of Object.entries(p)) if (Array.isArray(v) ? v.length : v) out[k] = v as string | string[];
  return out;
}

/** The profile columns to write. Empty lists are null because the database requires at least one item in a list. */
export function studentColumns(p: StudentProfile) {
  const list = (a: string[]) => (a.length ? a : null);
  return { ...p, interests: list(p.interests), study_modes: list(p.study_modes), study_languages: list(p.study_languages), availability: list(p.availability) };
}

/** The label of every answer a student gave, as [question, answer] rows in English, for the admin pages. */
export function studentFacts(p: StudentProfile): Array<[string, string]> {
  const one = (q: string, list: readonly Option[], v: string | null): Array<[string, string]> => {
    const l = labelOf(list, v);
    return l ? [[q, l]] : [];
  };
  const many = (q: string, list: readonly Option[], v: string[]): Array<[string, string]> => (v.length ? [[q, labelsOf(list, v).join(", ")]] : []);
  return [
    ...one("Education", EDUCATION_LEVELS, p.education_level),
    ...one("Right now", OCCUPATIONS, p.occupation),
    ...one("Islamic education", ISLAMIC_EDUCATION, p.islamic_education),
    ...one("Goal", STUDY_GOALS, p.study_goal),
    ...many("Wants to study", INTEREST_OPTIONS, p.interests),
    ...many("Prefers", STUDY_MODE_OPTIONS, p.study_modes),
    ...many("Languages", STUDY_LANGUAGE_OPTIONS, p.study_languages),
    ...many("Available", AVAILABILITY, p.availability),
    ...one("Age", AGE_GROUPS, p.age_group),
    ...(p.city ? [["City", p.city] as [string, string]] : []),
    ...one("Heard about us", STUDENT_REFERRALS, p.referral_source),
  ];
}
