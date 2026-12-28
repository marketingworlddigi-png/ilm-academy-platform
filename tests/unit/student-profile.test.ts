import { describe, expect, it } from "vitest";
import { studentAnswersFromForm, studentProfileSchema } from "@/lib/auth/schemas";
import {
  EMPTY_STUDENT_PROFILE, STUDENT_COLUMNS, cleanStudentProfile, hasStudentProfile, studentColumns, studentFacts, studentMetadata,
} from "@/lib/auth/student-profile";

const form = (pairs: Array<[string, string]>) => {
  const fd = new FormData();
  for (const [k, v] of pairs) fd.append(k, v);
  return fd;
};

/** The five compulsory answers, which every valid submission carries. */
const REQUIRED: Array<[string, string]> = [
  ["education_level", "matric"], ["occupation", "employed"], ["islamic_education", "hifz"], ["age_group", "25_34"], ["city", "Lahore"],
];
const withRequired = (extra: Array<[string, string]> = []) => form([...REQUIRED.filter(([k]) => !extra.some(([e]) => e === k)), ...extra]);

describe("studentAnswersFromForm and studentProfileSchema", () => {
  it("accepts the five required answers alone: everything else is optional", () => {
    const r = studentProfileSchema.safeParse(studentAnswersFromForm(withRequired()));
    expect(r.success).toBe(true);
    expect(r.data).toEqual({
      ...EMPTY_STUDENT_PROFILE, education_level: "matric", occupation: "employed", islamic_education: "hifz", age_group: "25_34", city: "Lahore",
    });
  });

  it("refuses an empty form, naming each missing answer in turn", () => {
    const r = studentProfileSchema.safeParse(studentAnswersFromForm(form([])));
    expect(r.success).toBe(false);
    expect(r.error?.issues.map((i) => i.path[0]).sort()).toEqual(["age_group", "city", "education_level", "islamic_education", "occupation"]);
    for (const [name] of REQUIRED) {
      // A blank dropdown (an empty string) is no answer, and so is a city of spaces.
      const missing = studentProfileSchema.safeParse(studentAnswersFromForm(withRequired([[name, name === "city" ? "   " : ""]])));
      expect(missing.success, name).toBe(false);
      expect(missing.error?.issues[0].path, name).toEqual([name]);
    }
  });

  it("treats the blank choice of an optional dropdown (an empty string) as no answer", () => {
    const r = studentProfileSchema.safeParse(studentAnswersFromForm(withRequired([["study_goal", ""], ["referral_source", ""]])));
    expect(r.success).toBe(true);
    expect(r.data?.study_goal).toBeNull();
    expect(r.data?.referral_source).toBeNull();
  });

  it("reads every answer, including repeated tick-boxes, and ignores fields that belong to the sign-up form", () => {
    const fd = form([
      ["fullName", "Ahmad Raza"], ["password", "secret"], ["education_level", "diploma"], ["occupation", "madrasa_student"],
      ["islamic_education", "hifz"], ["study_goal", "become_teacher"], ["interests", "quran"], ["interests", "arabic"],
      ["study_modes", "live_online"], ["study_languages", "ur"], ["study_languages", "en"], ["availability", "night"],
      ["age_group", "18_24"], ["city", "  Karachi "], ["referral_source", "social"],
    ]);
    const r = studentProfileSchema.safeParse(studentAnswersFromForm(fd));
    expect(r.data).toEqual({
      education_level: "diploma", occupation: "madrasa_student", islamic_education: "hifz", study_goal: "become_teacher",
      interests: ["quran", "arabic"], study_modes: ["live_online"], study_languages: ["ur", "en"], availability: ["night"],
      age_group: "18_24", city: "Karachi", referral_source: "social",
    });
  });

  it("removes a tick-box that was sent twice", () => {
    const r = studentProfileSchema.safeParse(studentAnswersFromForm(withRequired([["interests", "fiqh"], ["interests", "fiqh"]])));
    expect(r.data?.interests).toEqual(["fiqh"]);
  });

  it("rejects a value that is not on a list", () => {
    for (const [name, value] of [["education_level", "phd"], ["occupation", "astronaut"], ["islamic_education", "sheikh"], ["age_group", "under_13"], ["interests", "cooking"], ["availability", "midnight"]]) {
      expect(studentProfileSchema.safeParse(studentAnswersFromForm(withRequired([[name, value]]))).success, `${name}=${value}`).toBe(false);
    }
  });

  it("rejects a city of one character or more than 80, and accepts the limits", () => {
    for (const city of ["a", " b ", "x".repeat(81)]) expect(studentProfileSchema.safeParse(studentAnswersFromForm(withRequired([["city", city]]))).success, city).toBe(false);
    for (const city of ["Li", "y".repeat(80)]) expect(studentProfileSchema.safeParse(studentAnswersFromForm(withRequired([["city", city]]))).success, city).toBe(true);
  });

  it("gives a message for each missing required answer", () => {
    const messages = Object.fromEntries(studentProfileSchema.safeParse({}).error!.issues.map((i) => [i.path[0], i.message]));
    expect(messages).toEqual({
      education_level: "Choose your highest education completed", occupation: "Choose what best describes you now",
      islamic_education: "Choose your Islamic education so far", age_group: "Choose your age group", city: "Enter your city",
    });
  });
});

describe("cleanStudentProfile", () => {
  it("returns an empty profile for anything that is not an object", () => {
    for (const raw of [null, undefined, "x", 5, []]) expect(cleanStudentProfile(raw)).toEqual(EMPTY_STUDENT_PROFILE);
  });

  it("drops what is not on a list, removes repeats, and gives a list in the order the form shows it", () => {
    const p = cleanStudentProfile({ education_level: "phd", occupation: "employed", interests: ["kids", "x", "quran", "kids"], city: "A", availability: "evening" });
    expect(p).toEqual({ ...EMPTY_STUDENT_PROFILE, occupation: "employed", interests: ["quran", "kids"] });
  });
});

describe("what is stored", () => {
  const given = cleanStudentProfile({ education_level: "matric", interests: ["hadith"], city: "Lahore" });

  it("studentMetadata carries only the answers that were given", () => {
    expect(studentMetadata(given)).toEqual({ education_level: "matric", interests: ["hadith"], city: "Lahore" });
    expect(studentMetadata(EMPTY_STUDENT_PROFILE)).toEqual({});
  });

  it("studentColumns turns empty lists into null, because the database does not allow an empty list", () => {
    const c = studentColumns(given);
    expect(c).toMatchObject({ education_level: "matric", interests: ["hadith"], study_modes: null, study_languages: null, availability: null, occupation: null, city: "Lahore" });
    expect(Object.keys(c).join(", ")).toBe(STUDENT_COLUMNS);
  });

  it("hasStudentProfile is false until something is answered", () => {
    expect(hasStudentProfile(EMPTY_STUDENT_PROFILE)).toBe(false);
    expect(hasStudentProfile(given)).toBe(true);
    expect(hasStudentProfile(cleanStudentProfile({ availability: ["night"] }))).toBe(true);
  });

  it("studentFacts gives readable English rows for the admin, and nothing for an empty profile", () => {
    expect(studentFacts(EMPTY_STUDENT_PROFILE)).toEqual([]);
    expect(studentFacts(cleanStudentProfile({ islamic_education: "darse_complete", interests: ["quran", "fiqh"], city: "Multan", age_group: "35_49" }))).toEqual([
      ["Islamic education", "Completed the Darse Nizami (Alim or Alimah)"],
      ["Wants to study", "Qur'an and Tajweed, Fiqh"],
      ["Age", "35 to 49"],
      ["City", "Multan"],
    ]);
  });
});
