/**
 * The choices on the free-trial form, shared by the form (browser) and the server action that checks and saves it.
 * A request is saved as an enquiry in the house academy's inbox (see brand.ts), with these answers written into the message.
 */
export type TrialState = { status: "idle" | "sent" | "error"; message: string };
export const TRIAL_IDLE: TrialState = { status: "idle", message: "" };

/** The same form serves two pages: the free trial class and a request to enroll. */
export type Intent = "trial" | "enroll";
export const INTENTS: Intent[] = ["trial", "enroll"];

export type Opt = { v: string; label: string };

export const WHO: Opt[] = [
  { v: "child", label: "My child" },
  { v: "children", label: "More than one child" },
  { v: "me", label: "Myself" },
  { v: "adult", label: "My spouse, parent or another adult" },
];

/**
 * When the lesson is not for the person filling in the form, the form also asks for the learner's own name, so the academy can tell the
 * person who asked from the person who will learn. Choosing "Myself" asks nothing more: the one name is the learner's.
 */
export const LEARNER_NAME_LABEL: Record<string, string> = { child: "Child's name", children: "Children's names", adult: "Learner's name" };
export const LEARNER_NAME_MISSING: Record<string, string> = { child: "Enter your child's name", children: "Enter your children's names", adult: "Enter the learner's name" };

export const LEVELS: Opt[] = [
  { v: "none", label: "Has never read Arabic" },
  { v: "letters", label: "Knows some or all of the letters" },
  { v: "slow", label: "Reads the Quran slowly" },
  { v: "fluent", label: "Reads the Quran fluently" },
  { v: "hifz", label: "Has memorized part of the Quran" },
  { v: "unsure", label: "Not sure" },
];

export const FORMATS: Opt[] = [
  { v: "one", label: "One-to-one" },
  { v: "group", label: "Small group (up to 4)" },
  { v: "unsure", label: "Not sure yet" },
];

/** The learner's own gender. It lets us match a teacher and count brothers and sisters. "both" is offered only when there is more than one child. */
export const LEARNER_GENDERS: (Opt & { sub: string })[] = [
  { v: "male", label: "Male", sub: "A boy or a man" },
  { v: "female", label: "Female", sub: "A girl or a woman" },
  { v: "both", label: "Both", sub: "Boys and girls" },
];

export const GENDERS: Opt[] = [
  { v: "any", label: "No preference" },
  { v: "female", label: "A female teacher" },
  { v: "male", label: "A male teacher" },
];

export const ZONES: { group: string; items: Opt[] }[] = [
  {
    group: "United States",
    items: [
      { v: "America/New_York", label: "Eastern (New York)" },
      { v: "America/Chicago", label: "Central (Chicago)" },
      { v: "America/Denver", label: "Mountain (Denver)" },
      { v: "America/Phoenix", label: "Arizona (Phoenix)" },
      { v: "America/Los_Angeles", label: "Pacific (Los Angeles)" },
      { v: "America/Anchorage", label: "Alaska" },
      { v: "Pacific/Honolulu", label: "Hawaii" },
    ],
  },
  { group: "United Kingdom", items: [{ v: "Europe/London", label: "UK time (London)" }] },
  {
    group: "Canada",
    items: [
      { v: "America/Vancouver", label: "Pacific (Vancouver)" },
      { v: "America/Edmonton", label: "Mountain (Calgary, Edmonton)" },
      { v: "America/Regina", label: "Saskatchewan (Regina)" },
      { v: "America/Winnipeg", label: "Central (Winnipeg)" },
      { v: "America/Toronto", label: "Eastern (Toronto, Ottawa)" },
      { v: "America/Halifax", label: "Atlantic (Halifax)" },
      { v: "America/St_Johns", label: "Newfoundland (St. John's)" },
    ],
  },
  {
    group: "Australia",
    items: [
      { v: "Australia/Sydney", label: "Eastern (Sydney, Melbourne, Canberra)" },
      { v: "Australia/Brisbane", label: "Queensland (Brisbane)" },
      { v: "Australia/Adelaide", label: "South Australia (Adelaide)" },
      { v: "Australia/Darwin", label: "Northern Territory (Darwin)" },
      { v: "Australia/Perth", label: "Western Australia (Perth)" },
    ],
  },
  {
    group: "Europe",
    items: [
      { v: "Europe/Dublin", label: "Ireland (Dublin)" },
      { v: "Europe/Lisbon", label: "Portugal (Lisbon)" },
      { v: "Europe/Paris", label: "France (Paris)" },
      { v: "Europe/Berlin", label: "Germany (Berlin)" },
      { v: "Europe/Amsterdam", label: "Netherlands (Amsterdam)" },
      { v: "Europe/Brussels", label: "Belgium (Brussels)" },
      { v: "Europe/Madrid", label: "Spain (Madrid)" },
      { v: "Europe/Rome", label: "Italy (Rome)" },
      { v: "Europe/Vienna", label: "Austria (Vienna)" },
      { v: "Europe/Stockholm", label: "Sweden (Stockholm)" },
      { v: "Europe/Copenhagen", label: "Denmark (Copenhagen)" },
      { v: "Europe/Warsaw", label: "Poland (Warsaw)" },
      { v: "Europe/Athens", label: "Greece (Athens)" },
      { v: "Europe/Helsinki", label: "Finland (Helsinki)" },
      { v: "Europe/Bucharest", label: "Romania (Bucharest)" },
    ],
  },
  { group: "Other", items: [{ v: "other", label: "Another time zone (say which in the note)" }] },
];
export const ZONE_VALUES = ZONES.flatMap((g) => g.items.map((i) => i.v));

export const DAY_OPTS: Opt[] = [
  { v: "Mon", label: "Mon" }, { v: "Tue", label: "Tue" }, { v: "Wed", label: "Wed" }, { v: "Thu", label: "Thu" },
  { v: "Fri", label: "Fri" }, { v: "Sat", label: "Sat" }, { v: "Sun", label: "Sun" },
];

export const TIME_OPTS: Opt[] = [
  { v: "early", label: "Early morning, before 9" },
  { v: "day", label: "Daytime, 9 to 4" },
  { v: "after-school", label: "After school, 4 to 6" },
  { v: "evening", label: "Evening, 6 to 9" },
  { v: "late", label: "Late, after 9" },
];

export const labelOf = (opts: Opt[], v: string) => opts.find((o) => o.v === v)?.label ?? v;

/** The time-zone choice that matches the browser's own, or "other" when it is not one we list. */
export function zoneFromBrowser(tz: string | undefined): string {
  return tz && ZONE_VALUES.includes(tz) ? tz : "other";
}

export const TRIAL_NOT_READY = "Booking is not switched on yet. Please check back soon.";
