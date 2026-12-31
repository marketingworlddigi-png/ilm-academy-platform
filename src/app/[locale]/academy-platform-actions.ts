"use server";
import { cookies } from "next/headers";
import { z } from "zod";
import { requireUser } from "@/lib/auth/session";
import { emailProblem } from "@/lib/email-check";
import { NOT_FOUND_OR_DENIED } from "@/modules/catalog/errors";
import { idSchema } from "@/modules/catalog/schemas";
import { courseErrorMessage } from "@/modules/courses/schemas";
import { appShortNameSchema } from "@/modules/academy-platform/app-manifest";
import { isMissingMigration, platformErrorMessage } from "@/modules/academy-platform/errors";
import { storeImage } from "@/modules/academy-platform/images";
import { cleanScopes, HELPER_PRESETS, INVITE_KINDS } from "@/modules/academy-platform/staff";
import { sendTeamEmail, type TeamMail } from "@/modules/notifications/team-mail";
import {
  academyDetailsSchema, admissionDecisionSchema, announcementSchema, brandingSchema, courseTermsSchema, invoicePaymentSchema,
} from "@/modules/academy-platform/schemas";
import { finish, localeOf, raw, returnTo } from "./admin/action-utils";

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

type TeamPick = { email: string; kind: (typeof INVITE_KINDS)[number]; title: string | null };
type TeamArgs = { args: Record<string, unknown>; mailRole: TeamMail["role"]; mailTitle: string | null } | { error: string };

/** What the database needs to invite or add someone, and how the email should describe their place. Shared by both forms. */
function teamArgs(fd: FormData, academyId: string, { email, kind, title }: TeamPick): TeamArgs {
  // A teacher and a full administrator carry no extra arguments, so those invitations work on a database from before migration 36.
  const args: Record<string, unknown> = { p_academy: academyId, p_email: email, p_role: kind === "teacher" ? "instructor" : "academy_admin" };
  let mailTitle: string | null = null;
  if (kind === "accountant" || kind === "assistant") {
    mailTitle = title ?? HELPER_PRESETS[kind].title;
    args.p_scopes = HELPER_PRESETS[kind].scopes;
    args.p_title = mailTitle;
  } else if (kind === "custom") {
    const scopes = cleanScopes(fd.getAll("scopes"));
    if (scopes.length === 0) return { error: "Tick at least one thing this person may do." };
    args.p_scopes = scopes;
    if (title) args.p_title = title;
    mailTitle = title;
  }
  return { args, mailRole: kind === "teacher" ? "teacher" : kind === "admin" ? "administrator" : "helper", mailTitle };
}

async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

export async function inviteTeammate(fd: FormData) {
  const { l, supabase, academyId, base } = await ctx(fd);
  const parsed = inviteSchema.safeParse(raw(fd));
  if (!parsed.success) return finish(l, `${base}/teachers`, "error", first(parsed.error));
  const unusable = await emailProblem(parsed.data.email);
  if (unusable) return finish(l, `${base}/teachers`, "error", unusable);
  const made = teamArgs(fd, academyId, parsed.data);
  if ("error" in made) return finish(l, `${base}/teachers`, "error", made.error);
  const { data: token, error } = await supabase.rpc("invite_to_academy", made.args);
  if (error || !token) return finish(l, `${base}/teachers`, "error", platformErrorMessage(error));
  // The link is shown once, on the next page, and kept only in a short-lived cookie: it never goes into the address bar.
  (await cookies()).set("invite_link", String(token), { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 120 });
  return finish(l, `${base}/teachers`, "notice", `Invitation created for ${parsed.data.email}. Copy the link below, or email it from here.`);
}

const addSchema = inviteSchema.extend({ name: z.string().trim().max(80, "Keep the name under 80 characters").optional().transform((v) => v || null) });

/**
 * Adds someone to the team from a form, without a link. An email that already belongs to a confirmed account joins now; any other
 * address is held for 30 days and joins by itself the first time that person signs in with it (migration 63). The email, when
 * ticked, is sent straight away; it is not queued, and it never carries a link that could be reused.
 */
export async function addTeammate(fd: FormData) {
  const { l, supabase, academyId, base } = await ctx(fd);
  const back = `${base}/teachers`;
  const parsed = addSchema.safeParse(raw(fd));
  if (!parsed.success) return finish(l, back, "error", first(parsed.error));
  const unusable = await emailProblem(parsed.data.email);
  if (unusable) return finish(l, back, "error", unusable);
  const made = teamArgs(fd, academyId, parsed.data);
  if ("error" in made) return finish(l, back, "error", made.error);
  const { data, error } = await supabase.rpc("add_team_member", made.args);
  if (error && isMissingMigration(error)) {
    return finish(l, back, "error", "Adding someone directly needs a database update (migration 63) that has not been run yet. You can still create an invitation link.");
  }
  if (error || (data !== "joined" && data !== "waiting")) return finish(l, back, "error", platformErrorMessage(error));
  const { email, name } = parsed.data;
  let mailed = "";
  if (fd.get("send_email") === "on") {
    const { data: academy } = await supabase.from("academies").select("name").eq("id", academyId).maybeSingle();
    const sent = await sendTeamEmail({ kind: data, to: email, name, role: made.mailRole, title: made.mailTitle, academyName: (academy?.name as string | undefined) ?? null });
    mailed = sent.sent ? " We emailed them." : ` We could not email them because ${sent.reason}`;
    if (sent.sent && data === "waiting") {
      const { data: held } = await supabase.from("academy_invites").select("id").eq("academy_id", academyId).eq("email", email)
        .eq("status", "pending").order("created_at", { ascending: false }).limit(1).maybeSingle();
      await markEmailed(supabase, held?.id as string | undefined);
    }
  }
  return finish(l, back, "notice", data === "joined"
    ? `Added. ${email} is on your team now.${mailed}`
    : `Saved. ${email} has no account yet, so their place is held for 30 days and they join by themselves the first time they sign in with this address.${mailed}`);
}

/**
 * Records that a team email went out, so the Team page can tag the waiting row "Emailed". Before migration 65 the function is missing
 * and this reports false, so the caller falls back to telling the owner in a note at the top of the page.
 */
async function markEmailed(supabase: Awaited<ReturnType<typeof ctx>>["supabase"], invite: string | null | undefined): Promise<boolean> {
  if (!invite) return false;
  const { error } = await supabase.rpc("mark_invite_emailed", { p_invite: invite });
  return !error;
}

/**
 * Emails the invitation link that is on screen. The link exists only in the short-lived cookie that the invitation just set (the
 * database keeps a scrambled copy), so it is sent straight to the email service from here: it is never put in the email queue, never
 * logged and never placed in an address.
 */
export async function emailInvitation(fd: FormData) {
  const { l, supabase, academyId, base } = await ctx(fd);
  const back = `${base}/teachers`;
  const token = (await cookies()).get("invite_link")?.value;
  if (!token) return finish(l, back, "error", "That link has gone from this screen, so it cannot be emailed any more. Create a new invitation and press the button straight away.");
  const hash = await sha256Hex(token);
  const find = (cols: string) => supabase.from("academy_invites").select(cols).eq("academy_id", academyId).eq("token_hash", hash).maybeSingle();
  type Found = { id?: string; email: string; role: string; status: string; expires_at: string; scopes?: string[] | null; staff_title?: string | null };
  let found = await find("id, email, role, status, expires_at, scopes, staff_title");
  if (found.error) found = await find("id, email, role, status, expires_at");
  const invite = found.data as unknown as Found | null;
  if (!invite || invite.status !== "pending" || new Date(invite.expires_at).getTime() <= Date.now()) {
    return finish(l, back, "error", "That invitation is no longer open, so it cannot be emailed. Create a new one.");
  }
  const helper = invite.role === "academy_admin" && Array.isArray(invite.scopes) && invite.scopes.length > 0;
  const { data: academy } = await supabase.from("academies").select("name").eq("id", academyId).maybeSingle();
  const sent = await sendTeamEmail({
    kind: "link", to: invite.email, token, role: invite.role === "instructor" ? "teacher" : helper ? "helper" : "administrator",
    title: invite.staff_title ?? null, academyName: (academy?.name as string | undefined) ?? null,
  });
  if (!sent.sent) {
    return finish(l, back, "error", `We could not email ${invite.email} because ${sent.reason} The link is still on screen, so you can send it by WhatsApp or copy it.`);
  }
  // The "Emailed" tag on the waiting row says it; the note at the top is only needed when the tag cannot be saved yet (before migration 65).
  if (await markEmailed(supabase, invite.id)) return returnTo(l, back);
  return finish(l, back, "notice", `Email sent to ${invite.email}. The link in it works once and expires in 14 days.`);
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
