import type { ReactNode } from "react";
import type { Tr } from "@/lib/i18n/t";
import {
  AGE_GROUPS, AVAILABILITY, CITY_MAX, CITY_MIN, EDUCATION_LEVELS, INTEREST_OPTIONS, ISLAMIC_EDUCATION, OCCUPATIONS, STUDENT_REFERRALS,
  STUDY_GOALS, STUDY_LANGUAGE_OPTIONS, STUDY_MODE_OPTIONS, type StudentProfile,
} from "@/lib/auth/student-profile";
import { isAcademyMode } from "@/lib/site-mode";
import { ChoiceGroup, SelectField } from "./choice-group";

/**
 * On the academy website the questions fit an online Quran academy for the West: no Darse Nizami subject, no "in person" (every class
 * is online) and only the languages a class could be taught in. The stored codes and the server's rules are unchanged, so nothing
 * already saved is lost; the choices are only left out of the form.
 */
const ACADEMY_MODE_CODES = ["live_online", "recorded"];
const ACADEMY_LANGUAGE_CODES = ["en", "ar", "ur"];
function visibleOptions<T extends readonly (readonly [string, string])[]>(list: T, keep: (code: string) => boolean): readonly (readonly [string, string])[] {
  return isAcademyMode() ? list.filter((o) => keep(o[0])) : list;
}

/** A small heading that splits the long section into three short ones. */
function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="space-y-4 border-t border-line pt-5 first:border-t-0 first:pt-0">
      <p className="text-[0.7rem] font-bold uppercase tracking-[0.18em] text-ink-soft">{title}</p>
      {children}
    </div>
  );
}

/**
 * The questions about a student's schooling, religious education and goals. Education, what they do now, Islamic education so far,
 * age group and city are required (no tag, like every other required field on these forms); the rest carry an "(optional)" tag.
 * The names are the profile column names, so the same fields serve the sign-up form and the "Your background" card on the account
 * page (`defaults` filled in). The server enforces the same rules (studentProfileSchema).
 */
export function StudentBackgroundFields({ t, defaults }: { t: Tr; defaults?: Partial<StudentProfile> | null }) {
  const d = defaults ?? {};
  const opt = t("optional");
  return (
    <div className="space-y-6">
      <Group title={t("Education")}>
        <div className="grid gap-4 sm:grid-cols-2 sm:items-end">
          <SelectField id="education_level" name="education_level" label={t("Highest education completed")} options={EDUCATION_LEVELS} t={t} required defaultValue={d.education_level} />
          <SelectField id="occupation" name="occupation" label={t("What best describes you now?")} options={OCCUPATIONS} t={t} required defaultValue={d.occupation} />
        </div>
        <SelectField id="islamic_education" name="islamic_education" label={t("Islamic education so far")} options={ISLAMIC_EDUCATION} t={t} required
          hint={t("Choose the highest you have reached.")} defaultValue={d.islamic_education} />
      </Group>

      <Group title={t("Your goals")}>
        <SelectField id="study_goal" name="study_goal" label={t("What you want to achieve")} options={STUDY_GOALS} t={t} optionalLabel={opt} defaultValue={d.study_goal} />
        <ChoiceGroup legend={t("Subjects you want to study")} name="interests" type="checkbox" options={visibleOptions(INTEREST_OPTIONS, (c) => c !== "darse_nizami")} t={t} optionalLabel={opt}
          hint={t("Choose all that apply.")} selected={d.interests} />
        <ChoiceGroup legend={t("How you like to learn")} name="study_modes" type="checkbox" options={visibleOptions(STUDY_MODE_OPTIONS, (c) => ACADEMY_MODE_CODES.includes(c))} t={t} optionalLabel={opt} selected={d.study_modes} />
        <ChoiceGroup legend={t("Language you learn best in")} name="study_languages" type="checkbox" options={visibleOptions(STUDY_LANGUAGE_OPTIONS, (c) => ACADEMY_LANGUAGE_CODES.includes(c))} t={t} optionalLabel={opt} selected={d.study_languages} />
        <ChoiceGroup legend={t("When you can study")} name="availability" type="checkbox" options={AVAILABILITY} t={t} optionalLabel={opt} selected={d.availability} />
      </Group>

      <Group title={t("A little more")}>
        <div className="grid gap-4 sm:grid-cols-2 sm:items-end">
          <SelectField id="age_group" name="age_group" label={t("Age group")} options={AGE_GROUPS} t={t} required defaultValue={d.age_group} />
          <div>
            <label className="label" htmlFor="city">{t("City")}</label>
            <input className="field" id="city" name="city" required minLength={CITY_MIN} maxLength={CITY_MAX} autoComplete="address-level2" defaultValue={d.city ?? ""} />
          </div>
        </div>
        <SelectField id="referral_source" name="referral_source" label={t("How did you hear about us?")} options={STUDENT_REFERRALS} t={t} optionalLabel={opt} defaultValue={d.referral_source} />
      </Group>
    </div>
  );
}

/**
 * The background questions on the sign-up form. Always open (not a collapsed section) because some of the questions are required, and
 * a browser cannot show an error on a field that is hidden inside a closed <details>.
 */
export function StudentBackground({ t }: { t: Tr }) {
  return (
    <section aria-labelledby="student-background-title" className="rounded-2xl border border-line bg-paper-2/60 px-4 pb-5 pt-4">
      <h3 id="student-background-title" className="text-[0.98rem] font-semibold leading-tight">{t("Your background")}</h3>
      <p className="mb-5 mt-1 text-[0.82rem] leading-snug text-ink-soft">{t("Helps teachers place you in the right class. Questions marked optional can be skipped.")}</p>
      <StudentBackgroundFields t={t} />
    </section>
  );
}
