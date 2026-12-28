import type { AdmissionDetails } from "./types";

// Turns the answers the application wizard stores (admissions.details) into labelled lines for the academy's dashboard.

const FEE_CHOICE: Record<string, string> = {
  agree: "Happy with the fee",
  group_class: "Would like a group class, if it costs less",
  discuss: "Wants to talk about the fee first",
};

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function regionName(code: string): string {
  try {
    return new Intl.DisplayNames(["en"], { type: "region" }).of(code) ?? code;
  } catch {
    return code;
  }
}

/** "16:30" becomes "4:30 PM". Anything that is not a clock time is returned as it came. */
export function clockText(hhmm: string): string {
  const m = /^(\d{2}):(\d{2})$/.exec(hhmm);
  if (!m) return hhmm;
  const h = Number(m[1]);
  return `${h % 12 === 0 ? 12 : h % 12}:${m[2]} ${h < 12 ? "AM" : "PM"}`;
}

/** The age in whole years on a given day, from an ISO date of birth; null if the date is not usable. */
export function ageOn(dob: string, now: Date = new Date()): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dob);
  if (!m) return null;
  let age = now.getUTCFullYear() - Number(m[1]);
  if (now.getUTCMonth() + 1 < Number(m[2]) || (now.getUTCMonth() + 1 === Number(m[2]) && now.getUTCDate() < Number(m[3]))) age -= 1;
  return age >= 0 && age < 130 ? age : null;
}

export function admissionFacts(d: AdmissionDetails | null | undefined): [string, string][] {
  if (!d) return [];
  const rows: [string, string][] = [];
  if (d.father_name) rows.push(["Father's name", d.father_name]);
  if (d.gender) rows.push(["Gender", cap(d.gender)]);
  if (d.date_of_birth) {
    const age = ageOn(d.date_of_birth);
    rows.push(["Date of birth", `${d.date_of_birth}${age !== null ? ` (${age} years old)` : ""}`]);
  }
  const place = [d.city, d.country ? regionName(d.country) : null].filter(Boolean).join(", ");
  if (place) rows.push(["Lives in", place]);
  if (d.profession) rows.push(["Profession", d.profession]);
  if (d.language) rows.push(["Teaching language", cap(d.language)]);
  if (d.class_days?.length) rows.push(["Class days", d.class_days.map(cap).join(", ")]);
  if (d.preferred_time) rows.push(["Preferred time", clockText(d.preferred_time)]);
  if (d.fee_choice) rows.push(["About the fee", FEE_CHOICE[d.fee_choice] ?? d.fee_choice]);
  return rows;
}
