"use server";
import { cookies } from "next/headers";
import { z } from "zod";
import { requireUser } from "@/lib/auth/session";
import { NOT_FOUND_OR_DENIED } from "@/modules/catalog/errors";
import { idSchema } from "@/modules/catalog/schemas";
import { courseErrorMessage } from "@/modules/courses/schemas";
import { appShortNameSchema } from "@/modules/academy-platform/app-manifest";
import { platformErrorMessage } from "@/modules/academy-platform/errors";
import { storeImage } from "@/modules/academy-platform/images";
import { cleanScopes, HELPER_PRESETS, INVITE_KINDS } from "@/modules/academy-platform/staff";
import {
  academyDetailsSchema, admissionDecisionSchema, announcementSchema, brandingSchema, courseTermsSchema, invoicePaymentSchema,
} from "@/modules/academy-platform/schemas";
import { finish, localeOf, raw } from "./admin/action-utils";

// The academy dashboard's server actions. Each one finds the academy from its id (never from a path in the form), then calls a
// database function or does a plain write that row-level security limits to that academy's staff. Messages are shown as given.

const first = (e: { issues: { message: string }[] }) => e.issues[0]?.message ?? "Check the form and try again.";

async function ctx(fd: FormData) {
  const l = localeOf(fd);
  const { supabase, user } = await requireUser(l);
  const id = idSchema.safeParse(fd.get("academy_id"));
  const { data } = id.success ? await supabase.from("academies").select("slug").eq("id", id.data).maybeSingle() : { data: null };
  if (!id.success || !data) return finish(l, "/academy", "error", NOT_FOUND_OR_DENIED);
  return { l, supabase, user, academyId: id.data, base: `/academy/${data.slug}` };
}

// ------------------------------------------------------------------ students

export async function setStudentStatus(fd: FormData) {
  const { l, supabase, academyId, base } = await ctx(fd);
  const user = idSchema.safeParse(fd.get("user_id"));
  const status = String(fd.get("status"));
  if (!user.success || !["active", "suspended", "removed"].includes(status)) return finish(l, `${base}/students`, "error", NOT_FOUND_OR_DENIED);
  const { error } = await supabase.rpc("set_student_status", { p_academy: academyId, p_user: user.data, p_status: status });
  if (error) return finish(l, `${base}/students`, "error", platformErrorMessage(error));
  return finish(l, `${base}/students`, "notice",
    status === "active" ? "Student reinstated." : status === "suspended" ? "Student suspended. They cannot open your courses until you reinstate them." : "Student removed from your academy.");
}

/** Brother or sister, kept by the academy. The same button clears it: it posts an empty value when the chosen one is pressed again. */
export async function setStudentGender(fd: FormData) {
  const { l, supabase, academyId, base } = await ctx(fd);
  const user = idSchema.safeParse(fd.get("user_id"));
  const gender = String(fd.get("gender") ?? "");
  if (!user.success || !["male", "female", ""].includes(gender)) return finish(l, `${base}/students`, "error", NOT_FOUND_OR_DENIED);
  const { error } = await supabase.rpc("set_student_gender", { p_academy: academyId, p_user: user.data, p_gender: gender });
  if (error) return finish(l, `${base}/students`, "error", platformErrorMessage(error));
  return finish(l, `${base}/students`, "notice", gender === "male" ? "Marked as a brother." : gender === "female" ? "Marked as a sister." : "Brother or sister cleared.");
}

// ------------------------------------------------------------------ admissions

export async function decideAdmission(fd: FormData) {
  const { l, supabase, base } = await ctx(fd);
  const id = idSchema.safeParse(fd.get("admission_id"));
  const parsed = admissionDecisionSchema.safeParse(raw(fd));
  if (!id.success) return finish(l, `${base}/admissions`, "error", NOT_FOUND_OR_DENIED);
  if (!parsed.success) return finish(l, `${base}/admissions`, "error", first(parsed.error));
  const { error } = await supabase.rpc("decide_admission", { p_id: id.data, p_status: parsed.data.decision, p_note: parsed.data.note });
  if (error) return finish(l, `${base}/admissions`, "error", platformErrorMessage(error));
  const said = { contacted: "Marked as contacted.", approved: "Approved. The student now has access to the course.", rejected: "Application declined." } as const;
  return finish(l, `${base}/admissions`, "notice", said[parsed.data.decision]);
}

// ------------------------------------------------------------------ announcements

export async function postAnnouncement(fd: FormData) {
  const { l, supabase, user, academyId, base } = await ctx(fd);
  const parsed = announcementSchema.safeParse(raw(fd));
  if (!parsed.success) return finish(l, `${base}/announcements`, "error", first(parsed.error));
  // send_email is only sent when ticked, so posting still works on a database that has not had the notifications update yet.
  const { send_email: byEmail, ...fields } = parsed.data;
  const { error } = await supabase.from("academy_announcements").insert({ ...fields, ...(byEmail ? { send_email: true } : {}), academy_id: academyId, created_by: user.id });
  if (error) return finish(l, `${base}/announcements`, "error", platformErrorMessage(error));
  return finish(l, `${base}/announcements`, "notice", byEmail
    ? "Announcement posted. Your students will see it on their learning page and get an email within about 15 minutes."
    : "Announcement posted. Your students will see it on their learning page.");
}

/** Gives emails that failed another go, for example after the email settings were fixed. */
export async function retryFailedEmails(fd: FormData) {
  const { l, supabase, academyId, base } = await ctx(fd);
  const { data, error } = await supabase.rpc("retry_failed_emails", { p_academy: academyId });
  if (error) return finish(l, `${base}/notifications`, "error", platformErrorMessage(error));
  const n = typeof data === "number" ? data : 0;
  return finish(l, `${base}/notifications`, "notice", n > 0 ? `${n} ${n === 1 ? "email was" : "emails were"} queued to be sent again.` : "There were no failed emails to send again.");
}

export async function setAnnouncementPinned(fd: FormData) {
  const { l, supabase, academyId, base } = await ctx(fd);
  const id = idSchema.safeParse(fd.get("id"));
  if (!id.success) return finish(l, `${base}/announcements`, "error", NOT_FOUND_OR_DENIED);
  const { data, error } = await supabase.from("academy_announcements").update({ pinned: fd.get("pinned") === "true" }).eq("id", id.data).eq("academy_id", academyId).select("id");
  if (error) return finish(l, `${base}/announcements`, "error", platformErrorMessage(error));
  if (!data?.length) return finish(l, `${base}/announcements`, "error", NOT_FOUND_OR_DENIED);
  return finish(l, `${base}/announcements`, "notice", fd.get("pinned") === "true" ? "Pinned to the top." : "Unpinned.");
}

export async function deleteAnnouncement(fd: FormData) {
  const { l, supabase, academyId, base } = await ctx(fd);
  const id = idSchema.safeParse(fd.get("id"));
  if (!id.success) return finish(l, `${base}/announcements`, "error", NOT_FOUND_OR_DENIED);
  const { data, error } = await supabase.from("academy_announcements").delete().eq("id", id.data).eq("academy_id", academyId).select("id");
  if (error) return finish(l, `${base}/announcements`, "error", platformErrorMessage(error));
  if (!data?.length) return finish(l, `${base}/announcements`, "error", NOT_FOUND_OR_DENIED);
  return finish(l, `${base}/announcements`, "notice", "Announcement deleted.");
}

// ------------------------------------------------------------------ branding and details

export async function saveBranding(fd: FormData) {
  const { l, supabase, academyId, base } = await ctx(fd);
  const back = `${base}/branding`;
  const parsed = brandingSchema.safeParse(raw(fd));
  if (!parsed.success) return finish(l, back, "error", first(parsed.error));
  const patch: Record<string, unknown> = { ...parsed.data };
  // The app name is only on the form once the database has its column (migration 35), so a form without it leaves it alone.
  if (fd.has("app_short_name")) {
    const appName = appShortNameSchema.safeParse(String(fd.get("app_short_name") ?? ""));
    if (!appName.success) return finish(l, back, "error", first(appName.error));
    patch.app_short_name = appName.data;
  }
  for (const kind of ["logo", "cover"] as const) {
    const stored = await storeImage(supabase, academyId, kind, fd.get(kind));
    if (stored?.error) return finish(l, back, "error", stored.error);
    if (stored?.url) patch[`${kind}_url`] = stored.url;
    else if (fd.get(`remove_${kind}`) === "on") patch[`${kind}_url`] = null;
  }
  const { data, error } = await supabase.from("academies").update(patch).eq("id", academyId).select("id");
  if (error) return finish(l, back, "error", platformErrorMessage(error));
  if (!data?.length) return finish(l, back, "error", NOT_FOUND_OR_DENIED);
  return finish(l, back, "notice", "Saved. Your public page is updated.");
}

export async function saveAcademyDetails(fd: FormData) {
  const { l, supabase, academyId, base } = await ctx(fd);
  const parsed = academyDetailsSchema.safeParse(raw(fd));
  if (!parsed.success) return finish(l, `${base}/settings`, "error", first(parsed.error));
  const { data, error } = await supabase.from("academies").update(parsed.data).eq("id", academyId).select("id");
  if (error) return finish(l, `${base}/settings`, "error", platformErrorMessage(error));
  if (!data?.length) return finish(l, `${base}/settings`, "error", NOT_FOUND_OR_DENIED);
  return finish(l, `${base}/settings`, "notice", "Saved.");
}

// ------------------------------------------------------------------ team

const TITLE = z.string().trim().max(40, "Keep the job title under 40 characters").optional().transform((v) => v || null)
  .refine((v) => v === null || v.length >= 2, "Keep the job title between 2 and 40 characters");

const inviteSchema = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email address").max(254),
  kind: z.enum(INVITE_KINDS, { error: "Choose a role" }),
  title: TITLE,
});

export async function inviteTeammate(fd: FormData) {
  const { l, supabase, academyId, base } = await ctx(fd);
  const parsed = inviteSchema.safeParse(raw(fd));
  if (!parsed.success) return finish(l, `${base}/teachers`, "error", first(parsed.error));
  const { email, kind, title } = parsed.data;
  // A teacher and a full administrator carry no extra arguments, so those invitations work on a database from before migration 36.
  const args: Record<string, unknown> = { p_academy: academyId, p_email: email, p_role: kind === "teacher" ? "instructor" : "academy_admin" };
  if (kind === "accountant" || kind === "assistant") {
    args.p_scopes = HELPER_PRESETS[kind].scopes;
    args.p_title = title ?? HELPER_PRESETS[kind].title;
  } else if (kind === "custom") {
    const scopes = cleanScopes(fd.getAll("scopes"));
    if (scopes.length === 0) return finish(l, `${base}/teachers`, "error", "Tick at least one thing this person may do.");
    args.p_scopes = scopes;
    if (title) args.p_title = title;
  }
  const { data: token, error } = await supabase.rpc("invite_to_academy", args);
  if (error || !token) return finish(l, `${base}/teachers`, "error", platformErrorMessage(error));
  // The link is shown once, on the next page, and kept only in a short-lived cookie: it never goes into the address bar.
  (await cookies()).set("invite_link", String(token), { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 120 });
  return finish(l, `${base}/teachers`, "notice", `Invitation created for ${email}. Copy the link below and send it to them.`);
}

/** The owner changes what an administrator may do: everything, or only the ticked areas. */
export async function setStaffAccess(fd: FormData) {
  const { l, supabase, academyId, base } = await ctx(fd);
  const back = `${base}/teachers`;
  const member = idSchema.safeParse(fd.get("user_id"));
  const title = TITLE.safeParse(fd.get("title") ?? undefined);
  if (!member.success) return finish(l, back, "error", NOT_FOUND_OR_DENIED);
  if (!title.success) return finish(l, back, "error", first(title.error));
  const full = fd.get("access") === "full";
  const scopes = cleanScopes(fd.getAll("scopes"));
  if (!full && scopes.length === 0) return finish(l, back, "error", "Tick at least one thing this person may do.");
  const { error } = await supabase.rpc("set_staff_access", { p_academy: academyId, p_user: member.data, p_scopes: full ? null : scopes, p_title: title.data });
  if (error) return finish(l, back, "error", platformErrorMessage(error));
  return finish(l, back, "notice", full ? "Saved. This person is now a full administrator." : "Saved. This person can now only use the areas you ticked.");
}

export async function revokeInvitation(fd: FormData) {
  const { l, supabase, base } = await ctx(fd);
  const id = idSchema.safeParse(fd.get("invite_id"));
  if (!id.success) return finish(l, `${base}/teachers`, "error", NOT_FOUND_OR_DENIED);
  const { error } = await supabase.rpc("revoke_invite", { p_invite: id.data });
  if (error) return finish(l, `${base}/teachers`, "error", platformErrorMessage(error));
  return finish(l, `${base}/teachers`, "notice", "Invitation cancelled.");
}

export async function removeTeammate(fd: FormData) {
  const { l, supabase, academyId, base } = await ctx(fd);
  const user = idSchema.safeParse(fd.get("user_id"));
  if (!user.success) return finish(l, `${base}/teachers`, "error", NOT_FOUND_OR_DENIED);
  // The owner's row cannot be touched: the membership policy excludes it.
  const { data, error } = await supabase.from("memberships").update({ status: "removed" })
    .eq("academy_id", academyId).eq("user_id", user.data).in("role", ["instructor", "academy_admin"]).select("user_id");
  if (error) return finish(l, `${base}/teachers`, "error", platformErrorMessage(error));
  if (!data?.length) return finish(l, `${base}/teachers`, "error", NOT_FOUND_OR_DENIED);
  return finish(l, `${base}/teachers`, "notice", "Removed from your team. They can no longer open the dashboard or teach.");
}

// ------------------------------------------------------------------ course terms

export async function saveCourseTerms(fd: FormData) {
  const l = localeOf(fd);
  const { supabase } = await requireUser(l);
  const id = idSchema.safeParse(fd.get("course_id"));
  const { data: course } = id.success
    ? await supabase.from("courses").select("slug, academies!inner(slug)").eq("id", id.data).maybeSingle()
    : { data: null };
  const academy = course && [course.academies].flat()[0];
  if (!id.success || !course || !academy) return finish(l, "/academy", "error", NOT_FOUND_OR_DENIED);
  const back = `/academy/${academy.slug}/courses/${course.slug}`;
  const parsed = courseTermsSchema.safeParse(raw(fd));
  if (!parsed.success) return finish(l, back, "error", first(parsed.error));
  const { fee_rupees, ...rest } = parsed.data;
  const { data, error } = await supabase.from("courses").update({ ...rest, fee_paisa: Math.round(fee_rupees * 100) }).eq("id", id.data).select("id");
  if (error) return finish(l, back, "error", courseErrorMessage(error));
  if (!data?.length) return finish(l, back, "error", NOT_FOUND_OR_DENIED);
  return finish(l, back, "notice", "Enrolment terms saved.");
}

// ------------------------------------------------------------------ billing (the academy pays the platform)

export async function startInvoice(fd: FormData) {
  const { l, supabase, academyId, base } = await ctx(fd);
  const months = z.coerce.number().int().min(1).max(12).safeParse(fd.get("months"));
  if (!months.success) return finish(l, `${base}/billing`, "error", "Choose 1 to 12 months.");
  const { error } = await supabase.rpc("create_academy_invoice", { p_academy: academyId, p_months: months.data });
  if (error) return finish(l, `${base}/billing`, "error", platformErrorMessage(error));
  return finish(l, `${base}/billing`, "notice", "Invoice created. Pay it with one of the methods below, then enter the transaction ID.");
}

export async function payInvoice(fd: FormData) {
  const { l, supabase, base } = await ctx(fd);
  const id = idSchema.safeParse(fd.get("invoice_id"));
  const parsed = invoicePaymentSchema.safeParse(raw(fd));
  if (!id.success) return finish(l, `${base}/billing`, "error", NOT_FOUND_OR_DENIED);
  if (!parsed.success) return finish(l, `${base}/billing`, "error", first(parsed.error));
  const { error } = await supabase.rpc("submit_invoice_payment", { p_invoice: id.data, p_method: parsed.data.method, p_reference: parsed.data.reference, p_note: parsed.data.note });
  if (error) return finish(l, `${base}/billing`, "error", platformErrorMessage(error));
  return finish(l, `${base}/billing`, "notice", "Thank you. We are checking your payment and will activate your plan shortly.");
}

export async function switchPlan(fd: FormData) {
  const { l, supabase, academyId, base } = await ctx(fd);
  const plan = idSchema.safeParse(fd.get("plan_id"));
  if (!plan.success) return finish(l, `${base}/billing`, "error", NOT_FOUND_OR_DENIED);
  const { error } = await supabase.rpc("set_academy_plan", { p_academy: academyId, p_plan: plan.data });
  if (error) return finish(l, `${base}/billing`, "error", platformErrorMessage(error));
  return finish(l, `${base}/billing`, "notice", "Plan changed. The new price applies from your next invoice.");
}
