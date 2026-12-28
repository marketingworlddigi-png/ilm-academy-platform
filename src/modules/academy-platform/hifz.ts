import "server-only";
import { cache } from "react";
import { call } from "./data";
import type { HifzEntry, HifzOverviewRow } from "./hifz-labels";

// The Hifz diary (migration 40). Each read is a function that checks who is asking; a null means migration 40 has not been run yet.

/** Every active student with the last 30 days at a glance (staff with the classes scope). */
export const getHifzOverview = cache((academyId: string) => call<HifzOverviewRow[]>("hifz_overview", { p_academy: academyId }));

/** One student's diary for staff, newest first. */
export const getHifzDiary = cache((academyId: string, studentId: string) => call<HifzEntry[]>("hifz_diary", { p_academy: academyId, p_student: studentId, p_limit: 400 }));

/** The signed-in student's own diary. */
export const getMyHifz = cache(async (academyId: string) => (await call<HifzEntry[]>("my_hifz", { p_academy: academyId, p_limit: 400 })) ?? []);

/** A parent's view of their child's diary. */
export const getChildHifz = cache(async (link: string) => (await call<HifzEntry[]>("parent_child_hifz", { p_link: link, p_limit: 400 })) ?? []);
