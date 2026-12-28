import "server-only";
import { cache } from "react";
import { call } from "./data";
import type { Insights } from "./insights-labels";

// The owner's insights (migration 44). One function does the sums in the database; null means the update has not been run yet.
export const getInsights = cache((academyId: string) => call<Insights>("academy_insights", { p_academy: academyId, p_weeks: 12 }));
