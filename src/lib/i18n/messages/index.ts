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

/** One entry per English sentence: [english, urdu, arabic]. Add new areas by importing them here. */
export type Entry = readonly [en: string, ur: string, ar: string];

const AREAS: ReadonlyArray<readonly Entry[]> = [CHROME, HOME, LIBRARY, COMMERCE, PAGES, ACCOUNT, EDITORIAL, EDITORIAL_UI, LANDING];

const build = (idx: 1 | 2) => {
  const map: Record<string, string> = {};
  for (const area of AREAS) for (const e of area) map[e[0]] = e[idx];
  return map;
};

export const ALL_ENTRIES: readonly Entry[] = AREAS.flat();
export const MESSAGES: Record<Exclude<Locale, "en-pk">, Record<string, string>> = { "ur-pk": build(1), ar: build(2) };
