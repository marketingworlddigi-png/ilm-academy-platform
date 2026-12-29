import type { Locale } from "../config";
import { CHROME } from "./chrome";
import { HOME } from "./home";
import { LIBRARY } from "./library";
import { COMMERCE } from "./commerce";
import { PAGES } from "./pages";
import { ACCOUNT } from "./account";
import { EDITORIAL } from "./editorial";
import { EDITORIAL_UI } from "./editorial-ui";
import { LANDING } from "./landing";
import { BANNERS } from "./banners";
import { PROGRAMS } from "./programs";
import { POSITIONING } from "./positioning";
import { ADMISSION } from "./admission";
import { ACADEMY_PAGE } from "./academy-page";
import { ACADEMY_SIGNUP } from "./academy-signup";
import { STUDENT_SIGNUP } from "./student-signup";
import { QUICK_ADMISSION } from "./quick-admission";
import { STUDENT_ACADEMY } from "./student-academy";
import { NOTIFICATIONS } from "./notifications";
import { REPORTS } from "./reports";
import { PARENTS } from "./parents";
import { HIFZ } from "./hifz";
import { RECITATION } from "./recitation";
import { ENGAGEMENT } from "./engagement";
import { COUPONS } from "./coupons";
import { REFERRALS } from "./referrals";
import { CLASS_LIBRARY } from "./class-library";
import { ONLINE_PAYMENTS } from "./online-payments";
import { EXTERNAL_LINKS } from "./external-links";

/** One entry per English sentence: [english, urdu, arabic]. Add new areas by importing them here. */
export type Entry = readonly [en: string, ur: string, ar: string];

const AREAS: ReadonlyArray<readonly Entry[]> = [CHROME, HOME, LIBRARY, COMMERCE, PAGES, ACCOUNT, EDITORIAL, EDITORIAL_UI, LANDING, BANNERS, PROGRAMS, POSITIONING, ADMISSION, ACADEMY_PAGE, ACADEMY_SIGNUP, STUDENT_SIGNUP, QUICK_ADMISSION, STUDENT_ACADEMY, NOTIFICATIONS, REPORTS, PARENTS, HIFZ, RECITATION, ENGAGEMENT, COUPONS, CLASS_LIBRARY, ONLINE_PAYMENTS, EXTERNAL_LINKS, REFERRALS];

const build = (idx: 1 | 2) => {
  const map: Record<string, string> = {};
  for (const area of AREAS) for (const e of area) map[e[0]] = e[idx];
  return map;
};

export const ALL_ENTRIES: readonly Entry[] = AREAS.flat();
export const MESSAGES: Record<Exclude<Locale, "en-pk">, Record<string, string>> = { "ur-pk": build(1), ar: build(2) };
