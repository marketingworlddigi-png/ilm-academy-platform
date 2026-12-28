/**
 * Fees, trial and refund terms. These are DRAFT figures set from what comparable online academies charge for 30-minute lessons
 * (the market runs from about $30 to $90 a month for two to five lessons a week). The owner must confirm or change them here
 * before launch. Every number on the fees page, in the course pages and in the structured data reads from this file.
 *
 * The refund and cancellation terms below (REFUND_DAYS, REFUND_WINDOW, REFUND.lines) were approved by the owner on 2026-12-22.
 * On 2026-12-26 the owner added the last line (a longer refund period that the law of the family's country gives is followed instead).
 * The fee figures themselves stay as drafted until the owner changes them.
 */
export type Currency = "USD" | "GBP" | "CAD" | "EUR" | "AUD";
export const CURRENCIES: Currency[] = ["USD", "GBP", "CAD", "EUR", "AUD"];
export const SYMBOL: Record<Currency, string> = { USD: "$", GBP: "£", CAD: "C$", EUR: "€", AUD: "A$" };
export const CURRENCY_NAME: Record<Currency, string> = {
  USD: "US dollars",
  GBP: "British pounds",
  CAD: "Canadian dollars",
  EUR: "euros",
  AUD: "Australian dollars",
};

export type Format = "one" | "group";
export type Band = "core" | "advanced";

/** Lessons per week. Every plan is 30 minutes a lesson, billed monthly. */
export const DAYS = [2, 3, 4, 5] as const;
export type Days = (typeof DAYS)[number];

type Row = Record<Currency, number>;

/** Monthly price per student for a one-to-one plan. */
const ONE_CORE: Record<Days, Row> = {
  2: { USD: 40, GBP: 30, CAD: 50, EUR: 37, AUD: 60 },
  3: { USD: 55, GBP: 42, CAD: 70, EUR: 51, AUD: 83 },
  4: { USD: 70, GBP: 54, CAD: 90, EUR: 64, AUD: 105 },
  5: { USD: 85, GBP: 66, CAD: 110, EUR: 78, AUD: 128 },
};
/** Advanced courses (Hifz, Tafsir, Arabic Language) cost about a fifth more because the teacher needs more preparation and the lesson runs longer. */
const ONE_ADVANCED: Record<Days, Row> = {
  2: { USD: 48, GBP: 36, CAD: 60, EUR: 44, AUD: 72 },
  3: { USD: 66, GBP: 50, CAD: 84, EUR: 61, AUD: 99 },
  4: { USD: 84, GBP: 65, CAD: 108, EUR: 77, AUD: 126 },
  5: { USD: 102, GBP: 79, CAD: 132, EUR: 94, AUD: 153 },
};
/** Small group, per student, at most four students in the class. */
const GROUP_CORE: Record<Days, Row> = {
  2: { USD: 20, GBP: 15, CAD: 25, EUR: 18, AUD: 30 },
  3: { USD: 28, GBP: 21, CAD: 35, EUR: 26, AUD: 42 },
  4: { USD: 35, GBP: 27, CAD: 45, EUR: 32, AUD: 53 },
  5: { USD: 43, GBP: 33, CAD: 55, EUR: 40, AUD: 65 },
};
const GROUP_ADVANCED: Record<Days, Row> = {
  2: { USD: 24, GBP: 18, CAD: 30, EUR: 22, AUD: 36 },
  3: { USD: 34, GBP: 25, CAD: 42, EUR: 31, AUD: 51 },
  4: { USD: 42, GBP: 32, CAD: 54, EUR: 39, AUD: 63 },
  5: { USD: 52, GBP: 40, CAD: 66, EUR: 48, AUD: 78 },
};

export function price(format: Format, band: Band, days: Days, cur: Currency): number {
  const t = format === "one" ? (band === "core" ? ONE_CORE : ONE_ADVANCED) : band === "core" ? GROUP_CORE : GROUP_ADVANCED;
  return t[days][cur];
}

export const money = (n: number, cur: Currency) => `${SYMBOL[cur]}${n}`;

export const GROUP_MAX = 4;
export const SIBLING_DISCOUNT = 15;
export const LESSON_MINUTES = 30;
/** A longer lesson, for a course that needs more time or when a family asks. The standard stays 30 minutes on every card and tag; a longer lesson is priced in proportion. */
export const LONGER_LESSON_MINUTES = 45;

export const TRIAL = {
  minutes: 30,
  lines: [
    "One free 30-minute lesson, one-to-one, with a teacher chosen for the student's age and level.",
    "No card is asked for and nothing renews afterwards.",
    "The teacher listens to the student read or recite, and you leave with a plan: which course, how many lessons a week, and what to expect in the first month.",
    "Say if you would like a male or a female teacher. Sisters and girls can always have a female teacher.",
  ],
};

/** How many days after the first payment a family can stop and get that payment back. Every page that mentions it reads this. */
export const REFUND_DAYS = 7;
/** The same window as it is written on the pages. Keep it in step with REFUND_DAYS. */
export const REFUND_WINDOW = "one week";

export const REFUND = {
  days: REFUND_DAYS,
  window: REFUND_WINDOW,
  lines: [
    `If you stop within ${REFUND_WINDOW} of your first payment, you get that payment back. You do not need to give a reason.`,
    "After that, if you stop part-way through a month, the lessons you paid for and did not use are refunded.",
    "A lesson cancelled with at least 12 hours' notice is moved to another time, and a lesson cancelled by the academy is always rescheduled or refunded if demanded.",
    "If the law where you live gives you a refund or cancellation period longer than one week, we follow that longer period for you.",
  ],
};

export const INCLUDED = [
  "A live teacher on video, one-to-one or in a group of at most four",
  "A written note after each lesson of what was covered and what to practice",
  "Lesson days and times chosen around your family's week and your time zone",
  "A monthly message to the parent on the student's progress",
  "Lessons moved to another time if you tell us 12 hours before",
];

export const FEE_NOTES = [
  `Prices are per student, per month, for ${LESSON_MINUTES}-minute lessons. Where a course needs more time, or you ask for it, a lesson can run to ${LONGER_LESSON_MINUTES} minutes, priced the same way in proportion.`,
  `Brothers and sisters learning together get ${SIBLING_DISCOUNT}% off each additional child.`,
  "Fees are shown in US dollars, British pounds, Canadian dollars, euros and Australian dollars. Families in other countries are quoted in their own currency when they enquire. There is no setup fee and no contract.",
  "Anyone who enquires is quoted in writing before they pay anything.",
];

/**
 * Time zones of the countries that use the euro (Bulgaria joined on 1 January 2026), plus the larger EU countries that keep their own currency
 * (Sweden, Denmark, Poland, Czechia, Hungary, Romania). Those families see the euro list, which is the one the Europe page quotes; the dashboard
 * bills each student in their own currency.
 */
const EURO_ZONES = new Set([
  "Europe/Dublin", "Europe/Lisbon", "Atlantic/Madeira", "Atlantic/Azores", "Europe/Paris", "Europe/Berlin", "Europe/Busingen", "Europe/Amsterdam",
  "Europe/Brussels", "Europe/Madrid", "Atlantic/Canary", "Europe/Rome", "Europe/Vienna", "Europe/Athens", "Europe/Helsinki", "Europe/Mariehamn",
  "Europe/Tallinn", "Europe/Riga", "Europe/Vilnius", "Europe/Luxembourg", "Europe/Malta", "Europe/Bratislava", "Europe/Ljubljana", "Europe/Zagreb",
  "Asia/Nicosia", "Europe/Nicosia", "Europe/Sofia",
  "Europe/Stockholm", "Europe/Copenhagen", "Europe/Warsaw", "Europe/Prague", "Europe/Budapest", "Europe/Bucharest",
]);

/** Currency picked from the visitor's time zone. Falls back to USD. */
export function guessCurrency(timeZone: string | undefined): Currency {
  const z = timeZone ?? "";
  if (/^Australia\//.test(z)) return "AUD";
  if (EURO_ZONES.has(z)) return "EUR";
  if (z === "Europe/London" || z === "Europe/Belfast" || z === "Europe/Jersey" || z === "Europe/Guernsey" || z === "Europe/Isle_of_Man") return "GBP";
  if (/^America\/(Toronto|Vancouver|Edmonton|Winnipeg|Halifax|St_Johns|Regina|Montreal|Moncton|Glace_Bay|Goose_Bay|Whitehorse|Iqaluit|Yellowknife|Nipigon|Thunder_Bay)$/.test(z)) return "CAD";
  return "USD";
}

/** Lowest monthly price, for structured data and the home page. */
export function fromPrice(cur: Currency) {
  return price("group", "core", 2, cur);
}
