import "server-only";
import { cache } from "react";
import { call } from "./data";
import type { MyAttendanceRow } from "./classroom";
import type { MyFeeRow } from "./fees";
import type { ReportCard } from "./report-types";
import type { ChildRow, ParentLinkRow } from "./parent-labels";

// The parent view (migration 39). The academy lists links through a function that checks the Students scope; a parent reads a child only
// through functions that first prove the link is active, the plan includes the view and the student is still in good standing.

/** The academy's list: parents who are linked and the codes still waiting. Null when migration 39 has not been run. */
export const getParentLinks = cache((academyId: string) => call<ParentLinkRow[]>("parent_link_list", { p_academy: academyId }));

/** The children the signed-in parent follows, across academies. Null when migration 39 has not been run. */
export const getMyChildren = cache(() => call<ChildRow[]>("my_children", {}));

export const getChildAttendance = cache(async (link: string) => (await call<MyAttendanceRow[]>("parent_child_attendance", { p_link: link })) ?? []);
export const getChildFees = cache(async (link: string) => (await call<MyFeeRow[]>("parent_child_fees", { p_link: link })) ?? []);
export const getChildCards = cache(async (link: string) => (await call<ReportCard[]>("parent_child_report_cards", { p_link: link })) ?? []);
