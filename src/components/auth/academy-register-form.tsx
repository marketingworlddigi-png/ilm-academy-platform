import type { ReactNode } from "react";
import { COUNTRIES } from "@/lib/auth/registration";
import type { Tr } from "@/lib/i18n/t";
import {
  ACADEMY_TYPES, AUDIENCES, BOARDS, ESTABLISHED_MIN, OWNER_ROLES, REFERRAL_SOURCES, STUDENT_RANGES, SUBJECT_OPTIONS,
  TEACHER_RANGES, TEACHING_LANGUAGES, TEACHING_MODES,
} from "@/modules/academy-platform/profile-options";
import type { Registration } from "@/modules/academy-platform/profile";
import { PasswordField } from "./password-field";
import { ChoiceGroup, CheckRow, Optional, SelectField } from "./choice-group";
import { CountedTextarea } from "./counted-textarea";
import { SlugField } from "./slug-field";
import { RegisterWizard, type WizardStep } from "./register-wizard";

/** Which step an error from the server belongs to (the message is the English key), so the form reopens on the right one. */
export function errorStepFor(error: string | null | undefined): number | undefined {
  if (!error) return undefined;
  if (/web address|academy name|kind of academy|subject|description|academy details/i.test(error)) return 0;
  if (/country|city|board|tradition|year|link/i.test(error)) return 1;
  return 2;
}

/**
 * The questions of the academy registration, in three steps. The same questions serve the sign-up page (which also creates the owner's
 * account: name, email and password) and "Register an academy" for someone who is already signed in (`mode="signed-in"`).
 */
export function AcademyRegisterForm({ t, locale, mode, action, prefix, defaults, error }: {
  t: Tr; locale: string; mode: "signup" | "signed-in"; action: (fd: FormData) => void | Promise<void>; prefix: string;
  defaults?: Partial<Registration> | null; error?: string | null;
}) {
  const d = defaults ?? {};
  const opt = t("optional");
  const signup = mode === "signup";
  const year = new Date().getFullYear();

  const about: ReactNode = (
    <>
      <SlugField nameLabel={t("Academy name")} slugLabel={t("Web address")} prefix={prefix}
        hint={t("Letters, numbers and hyphens, 3 to 40 characters. Students will open this link, and it cannot be changed later.")}
        checkingLabel={t("Checking the address")} freeLabel={t("This address is available")} takenLabel={t("That web address is already taken. Try another.")}
        defaultName={d.name} defaultSlug={d.slug} />
      <ChoiceGroup legend={t("Type of academy")} name="academy_type" type="radio" required options={ACADEMY_TYPES} t={t} selected={d.academy_type ? [d.academy_type] : []} />
      <ChoiceGroup legend={t("What you teach")} name="subjects" type="checkbox" required options={SUBJECT_OPTIONS} t={t} hint={t("Choose all that apply.")}
        groupMessage={t("Choose at least one subject you teach")} selected={d.subjects} />
      <CountedTextarea id="description" name="description" label={t("Short description")} optionalLabel={opt} maxLength={300} defaultValue={d.description ?? ""}
        placeholder={t("For example: Qur'an, Tajweed and Arabic for children and adults, taught live online.")} leftLabel={t("{n} characters left")} />
    </>
  );

  const where: ReactNode = (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        <div><label className="label" htmlFor="country">{t("Country")}</label>
          <select className="field" id="country" name="country" defaultValue={d.country ?? "PK"} required>
            {COUNTRIES.map(([code, name]) => <option key={code} value={code}>{t(name)}</option>)}
          </select></div>
        <div><label className="label" htmlFor="city">{t("City")}</label>
          <input className="field" id="city" name="city" required minLength={2} maxLength={80} autoComplete="address-level2" defaultValue={d.city ?? ""} /></div>
      </div>
      <ChoiceGroup legend={t("Board or tradition")} name="board" type="radio" required options={BOARDS} t={t} selected={d.board ? [d.board] : []} />

      <div className="border-t border-line pt-5">
        <p className="text-[0.7rem] font-bold uppercase tracking-[0.18em] text-ink-soft">{t("Optional details")}</p>
        <p className="mt-1 text-sm text-ink-soft">{t("These help students and parents trust your academy. You can add or change them later in Settings.")}</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 sm:items-end">
        <div><label className="label" htmlFor="established_year">{t("Year started")}<Optional label={opt} /></label>
          <input className="field" id="established_year" name="established_year" type="number" inputMode="numeric" min={ESTABLISHED_MIN} max={year} placeholder="2012" dir="ltr" defaultValue={d.established_year ?? ""} /></div>
        <div><label className="label" htmlFor="website_url">{t("Website or social page")}<Optional label={opt} /></label>
          <input className="field" id="website_url" name="website_url" type="url" inputMode="url" maxLength={300} placeholder="https://" dir="ltr" autoCapitalize="none" defaultValue={d.link ?? ""} /></div>
      </div>
      <ChoiceGroup legend={t("Who you teach")} name="audience" type="checkbox" options={AUDIENCES} t={t} optionalLabel={opt} selected={d.audience} />
      <ChoiceGroup legend={t("How you teach")} name="teaching_modes" type="checkbox" options={TEACHING_MODES} t={t} optionalLabel={opt} selected={d.teaching_modes} />
      <ChoiceGroup legend={t("Teaching languages")} name="languages" type="checkbox" options={TEACHING_LANGUAGES} t={t} optionalLabel={opt} selected={d.languages} />
      <div className="grid gap-4 sm:grid-cols-2 sm:items-end">
        <SelectField id="student_range" name="student_range" label={t("Number of students")} options={STUDENT_RANGES} t={t} optionalLabel={opt} defaultValue={d.student_range} />
        <SelectField id="teacher_range" name="teacher_range" label={t("Number of teachers")} options={TEACHER_RANGES} t={t} optionalLabel={opt} defaultValue={d.teacher_range} />
      </div>
    </>
  );

  const you: ReactNode = (
    <>
      {signup && (
        <>
          <div><label className="label" htmlFor="full_name">{t("Full name")}</label>
            <input className="field" id="full_name" name="full_name" autoComplete="name" required minLength={2} maxLength={100} /></div>
          <div><label className="label" htmlFor="email">{t("Email")}</label>
            <input className="field" id="email" name="email" type="email" autoComplete="email" required maxLength={254} /></div>
        </>
      )}
      <div><label className="label" htmlFor="whatsapp">{t("WhatsApp number")}</label>
        <input className="field" id="whatsapp" name="whatsapp" type="tel" inputMode="tel" autoComplete="tel" required maxLength={24} placeholder="+92 300 1234567" dir="ltr" defaultValue={d.whatsapp ?? ""} />
        <p className="mt-1.5 text-xs text-ink-soft">{t("We use this to reach you about your application. It stays private unless you choose to show it below.")}</p></div>
      {signup && (
        <div className="grid gap-4 sm:grid-cols-2">
          <PasswordField id="password" name="password" label={t("Password (10+ characters)")} autoComplete="new-password" minLength={10} showLabel={t("Show")} hideLabel={t("Hide")} />
          <PasswordField id="confirm" name="confirm" label={t("Confirm password")} autoComplete="new-password" minLength={10} showLabel={t("Show")} hideLabel={t("Hide")} />
        </div>
      )}

      <div className="border-t border-line pt-5">
        <fieldset className="min-w-0 space-y-2.5">
          <legend className="label !mb-1">{t("What visitors see on your page")}</legend>
          <p className="text-sm text-ink-soft">{t("Your academy page always has an Apply button. Your contact details are shown only if you tick them.")}</p>
          <CheckRow name="show_whatsapp" label={t("Show my WhatsApp number on my academy page")} defaultChecked={d.show_whatsapp ?? true} />
          <CheckRow name="show_email" label={t("Show my email address on my academy page")} defaultChecked={d.show_email ?? false} />
        </fieldset>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 sm:items-end">
        <SelectField id="owner_role" name="owner_role" label={t("Your role")} options={OWNER_ROLES} t={t} optionalLabel={opt} defaultValue={d.owner_role} />
        <SelectField id="referral_source" name="referral_source" label={t("How did you hear about us?")} options={REFERRAL_SOURCES} t={t} optionalLabel={opt} defaultValue={d.referral_source} />
      </div>

      <CheckRow name="terms" required label={t("I am authorised to register this academy and will describe my courses and certificates honestly.")} />
    </>
  );

  const steps: WizardStep[] = [
    { title: t("About your academy"), caption: t("The basics students and parents will see first."), node: about },
    { title: t("Where and who"), caption: t("Where you are and which tradition you follow. The rest is optional, but it helps families trust you."), node: where },
    { title: t("About you"), caption: signup ? t("How we reach you, and the details you will sign in with.") : t("How we reach you about this application."), node: you },
  ];

  return (
    <RegisterWizard action={action} storageKey={`ilm-academy-register-${mode}`} errorStep={errorStepFor(error)} steps={steps}
      hidden={<input type="hidden" name="locale" value={locale} />}
      labels={{ next: t("Continue"), back: t("Back"), submit: signup ? t("Register my academy") : t("Submit for review"), progress: t("Registration progress"), stepOf: t("Step {n} of {total}") }} />
  );
}
