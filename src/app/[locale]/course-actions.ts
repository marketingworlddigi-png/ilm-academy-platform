"use server";
import { z } from "zod";
import { msg } from "@/lib/i18n/format";
import { requireUser } from "@/lib/auth/session";
import { templateById } from "@/modules/academy-platform/course-templates";
import { isHouseAcademy } from "@/modules/academy-platform/data";
import { isSiteCourse, siteCourseImports } from "@/modules/academy-platform/site-courses";
import { sitePageFromForm } from "@/modules/academy-platform/site-page";
import { isMissingMigration } from "@/modules/academy-platform/errors";
import { NOT_FOUND_OR_DENIED } from "@/modules/catalog/errors";
import { idSchema } from "@/modules/catalog/schemas";
import { courseErrorMessage, courseSchema, courseSlugSchema, lessonSchema, moduleSchema, newCourseSchema } from "@/modules/courses/schemas";
import { finish, localeOf, raw } from "./admin/action-utils";

// Staff actions are plain table writes: RLS lets only the academy's owner/admin write and triggers enforce the rules.
// Redirect targets are rebuilt from the database, never taken from the form.

type Supa = Awaited<ReturnType<typeof requireUser>>["supabase"];

async function courseHome(supabase: Supa, courseId: string) {
  const { data } = await supabase.from("courses").select("slug, academies!inner(slug)").eq("id", courseId).maybeSingle();
  const a = data && [data.academies].flat()[0];
  return data && a ? { manage: `/academy/${a.slug}/courses/${data.slug}`, academy: a.slug, course: data.slug } : null;
}

const firstIssue = (e: { issues: { message: string }[] }) => e.issues[0]?.message ?? "Check the form and try again.";

export async function createCourse(fd: FormData) {
  const l = localeOf(fd);
  const { supabase, user } = await requireUser(l);
  const academyId = idSchema.safeParse(fd.get("academy_id"));
  const { data: academy } = academyId.success ? await supabase.from("academies").select("slug").eq("id", academyId.data).maybeSingle() : { data: null };
  if (!academyId.success || !academy) return finish(l, "/academy", "error", NOT_FOUND_OR_DENIED);
  const back = `/academy/${academy.slug}/courses`;
  const parsed = newCourseSchema.safeParse(raw(fd));
  if (!parsed.success) return finish(l, back, "error", firstIssue(parsed.error));
  const { error } = await supabase.from("courses").insert({ ...parsed.data, academy_id: academyId.data, created_by: user.id });
  if (error) return finish(l, back, "error", courseErrorMessage(error));
  return finish(l, `${back}/${parsed.data.slug}`, "notice", "Course created as a draft. Add a module and a lesson, then publish it.");
}

// A draft course with its modules and lessons already in place, from one of the starting outlines. The title and web address are
// optional: left empty they come from the template, and the address gets a number added if the academy already uses it.
const fromTemplateSchema = z.object({
  template: z.string().trim().max(40),
  title: z.string().trim().max(160, "Keep the title under 160 characters").optional().transform((v) => v || null),
  slug: z.string().trim().max(60, "The web address needs 3 to 60 lowercase letters, numbers or hyphens").optional().transform((v) => v || null),
});

export async function createCourseFromTemplate(fd: FormData) {
  const l = localeOf(fd);
  const { supabase } = await requireUser(l);
  const academyId = idSchema.safeParse(fd.get("academy_id"));
  const { data: academy } = academyId.success ? await supabase.from("academies").select("slug").eq("id", academyId.data).maybeSingle() : { data: null };
  if (!academyId.success || !academy) return finish(l, "/academy", "error", NOT_FOUND_OR_DENIED);
  const back = `/academy/${academy.slug}/courses`;

  const parsed = fromTemplateSchema.safeParse(raw(fd));
  const template = parsed.success ? templateById(parsed.data.template) : undefined;
  if (!parsed.success || !template) return finish(l, back, "error", parsed.success ? "Choose a template first." : firstIssue(parsed.error));

  const title = parsed.data.title ?? template.name;
  if (title.length < 3) return finish(l, back, "error", "Enter a course title (at least 3 characters)");

  let slug: string;
  if (parsed.data.slug) {
    const s = courseSlugSchema.safeParse(parsed.data.slug);
    if (!s.success) return finish(l, back, "error", firstIssue(s.error));
    slug = s.data;
  } else {
    const { data: used } = await supabase.from("courses").select("slug").eq("academy_id", academyId.data).like("slug", `${template.slug}%`);
    const taken = new Set((used ?? []).map((r) => r.slug));
    slug = template.slug;
    for (let n = 2; taken.has(slug) && n < 100; n++) slug = `${template.slug}-${n}`;
  }

  const { error } = await supabase.rpc("create_course_from_outline", {
    p_academy: academyId.data, p_title: title, p_slug: slug, p_summary: template.summary, p_outline: template.outline,
  });
  if (error) {
    const text = isMissingMigration(error) ? "Templates need database update 35, which has not been run yet. Ask the platform team to run it." : courseErrorMessage(error);
    return finish(l, back, "error", text);
  }
  return finish(l, `${back}/${slug}`, "notice", `Draft course created from the "${template.name}" template. Rename anything you like, add your own lesson content, then publish it.`);
}

// The owner's own academy offers the courses its website describes. This adds each of them as a draft course with the website's text,
// and one module whose lessons are what the website says students work on. A course that is already there is left exactly as it is, so
// pressing the button again only adds what is missing. Drafts, not published: the lessons are titles only until the teachers fill them in.
export async function importSiteCourses(fd: FormData) {
  const l = localeOf(fd);
  const { supabase } = await requireUser(l);
  const academyId = idSchema.safeParse(fd.get("academy_id"));
  const { data: academy } = academyId.success ? await supabase.from("academies").select("slug").eq("id", academyId.data).maybeSingle() : { data: null };
  if (!academyId.success || !academy) return finish(l, "/academy", "error", NOT_FOUND_OR_DENIED);
  const back = `/academy/${academy.slug}/courses`;
  if (!isHouseAcademy(academy.slug)) return finish(l, back, "error", "Only the owner's own academy can add the website's courses.");

  const { data: used } = await supabase.from("courses").select("slug").eq("academy_id", academyId.data);
  const taken = new Set((used ?? []).map((r) => r.slug));
  const todo = siteCourseImports().filter((c) => !taken.has(c.slug));
  if (todo.length === 0) return finish(l, back, "notice", "Every course on your website is already here. Nothing was added.");

  let added = 0;
  let problem: string | null = null;
  for (const c of todo) {
    const { error } = await supabase.rpc("create_course_from_outline", {
      p_academy: academyId.data, p_title: c.title, p_slug: c.slug, p_summary: c.summary, p_outline: c.outline,
    });
    if (error) {
      // Without migration 35 or past a plan limit every further course would fail the same way, so stop and say why.
      if (isMissingMigration(error)) { problem = "Adding courses needs database update 35, which has not been run yet."; break; }
      if (error.code === "53400") { problem = courseErrorMessage(error); break; }
      problem ??= `${c.title}: ${courseErrorMessage(error)}`;
      continue;
    }
    added++;
    // The summary is on the course already; the longer text is written next. If this part fails the course still exists and its page can be edited.
    await supabase.from("courses").update({ description: c.description }).eq("academy_id", academyId.data).eq("slug", c.slug);
  }

  const failed = todo.length - added;
  if (added === 0) return finish(l, back, "error", problem ?? "No course could be added.");
  const text = `Added ${added} ${added === 1 ? "course" : "courses"} from your website as drafts. Open any course to add its lessons and publish it.`;
  return finish(l, back, "notice", failed > 0 ? `${text} ${failed} could not be added${problem ? ` (${problem})` : ""}.` : text);
}

async function withCourse(fd: FormData, field = "course_id") {
  const l = localeOf(fd);
  const { supabase } = await requireUser(l);
  const id = idSchema.safeParse(fd.get(field));
  const home = id.success ? await courseHome(supabase, id.data) : null;
  return { l, supabase, id: id.success ? id.data : null, home };
}

export async function updateCourse(fd: FormData) {
  const { l, supabase, id, home } = await withCourse(fd, "id");
  if (!id || !home) return finish(l, "/academy", "error", NOT_FOUND_OR_DENIED);
  const parsed = courseSchema.safeParse(raw(fd));
  if (!parsed.success) return finish(l, home.manage, "error", firstIssue(parsed.error));
  const { data, error } = await supabase.from("courses").update(parsed.data).eq("id", id).select("id");
  if (error) return finish(l, home.manage, "error", courseErrorMessage(error));
  if (!data?.length) return finish(l, home.manage, "error", NOT_FOUND_OR_DENIED);
  // The slug may have changed, so go to the new address.
  return finish(l, `/academy/${home.academy}/courses/${parsed.data.slug}`, "notice", "Saved.");
}

/** The website page of a course in the owner's own academy: group, photograph, facts and questions. Staff write it like any other course column. */
export async function saveSitePage(fd: FormData) {
  const { l, supabase, id, home } = await withCourse(fd, "id");
  if (!id || !home) return finish(l, "/academy", "error", NOT_FOUND_OR_DENIED);
  if (!isHouseAcademy(home.academy)) return finish(l, home.manage, "error", "Only your own academy has a website page.");
  if (isSiteCourse(home.course)) return finish(l, home.manage, "error", "This course already has a page written for the website, so it cannot be changed here.");
  const parsed = sitePageFromForm(fd);
  if (!parsed.ok) return finish(l, home.manage, "error", parsed.message);
  const { data, error } = await supabase.from("courses").update({ site_page: parsed.page }).eq("id", id).select("id");
  if (error) return finish(l, home.manage, "error", isMissingMigration(error) ? "The website page needs database update 52, which has not been run yet." : courseErrorMessage(error));
  if (!data?.length) return finish(l, home.manage, "error", NOT_FOUND_OR_DENIED);
  return finish(l, home.manage, "notice", "Saved. It shows on the website within a minute once the course is published.");
}

export async function setCourseStatus(fd: FormData) {
  const { l, supabase, id, home } = await withCourse(fd, "id");
  if (!id || !home) return finish(l, "/academy", "error", NOT_FOUND_OR_DENIED);
  const status = String(fd.get("status"));
  // Publishing is a platform decision: staff submit for review instead (see submitCourseForReview).
  if (status !== "draft" && status !== "archived") return finish(l, home.manage, "error", "Submit the course for review to publish it.");
  const { data, error } = await supabase.from("courses").update({ status }).eq("id", id).select("id");
  if (error) return finish(l, home.manage, "error", courseErrorMessage(error));
  if (!data?.length) return finish(l, home.manage, "error", NOT_FOUND_OR_DENIED);
  return finish(l, home.manage, "notice", status === "draft" ? "Moved back to draft. Submit it for review to publish it again." : "Archived. It is hidden from students.");
}

export async function submitCourseForReview(fd: FormData) {
  const { l, supabase, id, home } = await withCourse(fd, "id");
  if (!id || !home) return finish(l, "/academy", "error", NOT_FOUND_OR_DENIED);
  const { error } = await supabase.rpc("submit_course_for_review", { p_course: id });
  if (error) return finish(l, home.manage, "error", courseErrorMessage(error));
  return finish(l, home.manage, "notice", "Submitted. A platform administrator will review it before it goes live.");
}

export async function withdrawCourseSubmission(fd: FormData) {
  const { l, supabase, id, home } = await withCourse(fd, "id");
  if (!id || !home) return finish(l, "/academy", "error", NOT_FOUND_OR_DENIED);
  const { error } = await supabase.rpc("withdraw_course_submission", { p_course: id });
  if (error) return finish(l, home.manage, "error", courseErrorMessage(error));
  return finish(l, home.manage, "notice", "Submission withdrawn. The course is a draft again.");
}

export async function addModule(fd: FormData) {
  const { l, supabase, id, home } = await withCourse(fd);
  if (!id || !home) return finish(l, "/academy", "error", NOT_FOUND_OR_DENIED);
  const parsed = moduleSchema.safeParse(raw(fd));
  if (!parsed.success) return finish(l, home.manage, "error", firstIssue(parsed.error));
  const { count } = await supabase.from("course_modules").select("id", { count: "exact", head: true }).eq("course_id", id);
  const { error } = await supabase.from("course_modules").insert({ course_id: id, title: parsed.data.title, position: (count ?? 0) + 1 });
  if (error) return finish(l, home.manage, "error", courseErrorMessage(error));
  return finish(l, home.manage, "notice", "Module added.");
}

export async function deleteModule(fd: FormData) {
  const l = localeOf(fd);
  const { supabase } = await requireUser(l);
  const mid = idSchema.safeParse(fd.get("id"));
  const { data: m } = mid.success ? await supabase.from("course_modules").select("course_id").eq("id", mid.data).maybeSingle() : { data: null };
  const home = m ? await courseHome(supabase, m.course_id) : null;
  if (!mid.success || !home) return finish(l, "/academy", "error", NOT_FOUND_OR_DENIED);
  const { error } = await supabase.from("course_modules").delete().eq("id", mid.data);
  if (error) return finish(l, home.manage, "error", error.code === "23503" ? "Delete the lessons in this module first." : courseErrorMessage(error));
  return finish(l, home.manage, "notice", "Module removed.");
}

export async function addLesson(fd: FormData) {
  const { l, supabase, id, home } = await withCourse(fd);
  const moduleId = idSchema.safeParse(fd.get("module_id"));
  if (!id || !home || !moduleId.success) return finish(l, "/academy", "error", NOT_FOUND_OR_DENIED);
  const parsed = lessonSchema.safeParse(raw(fd));
  if (!parsed.success) return finish(l, home.manage, "error", firstIssue(parsed.error));
  const { count } = await supabase.from("lessons").select("id", { count: "exact", head: true }).eq("course_id", id);
  const { error } = await supabase.from("lessons").insert({ ...parsed.data, course_id: id, module_id: moduleId.data, position: (count ?? 0) + 1 });
  if (error) return finish(l, home.manage, "error", courseErrorMessage(error));
  return finish(l, home.manage, "notice", "Lesson added.");
}

export async function updateLesson(fd: FormData) {
  const l = localeOf(fd);
  const { supabase } = await requireUser(l);
  const lid = idSchema.safeParse(fd.get("id"));
  const { data: row } = lid.success ? await supabase.from("lessons").select("course_id").eq("id", lid.data).maybeSingle() : { data: null };
  const home = row ? await courseHome(supabase, row.course_id) : null;
  if (!lid.success || !home) return finish(l, "/academy", "error", NOT_FOUND_OR_DENIED);
  const parsed = lessonSchema.safeParse(raw(fd));
  if (!parsed.success) return finish(l, home.manage, "error", firstIssue(parsed.error));
  const position = Math.max(0, Math.min(9999, Math.trunc(Number(fd.get("position")) || 0)));
  const { data, error } = await supabase.from("lessons").update({ ...parsed.data, position }).eq("id", lid.data).select("id");
  if (error) return finish(l, home.manage, "error", courseErrorMessage(error));
  if (!data?.length) return finish(l, home.manage, "error", NOT_FOUND_OR_DENIED);
  return finish(l, home.manage, "notice", "Lesson saved.");
}

export async function deleteLesson(fd: FormData) {
  const l = localeOf(fd);
  const { supabase } = await requireUser(l);
  const lid = idSchema.safeParse(fd.get("id"));
  const { data: row } = lid.success ? await supabase.from("lessons").select("course_id").eq("id", lid.data).maybeSingle() : { data: null };
  const home = row ? await courseHome(supabase, row.course_id) : null;
  if (!lid.success || !home) return finish(l, "/academy", "error", NOT_FOUND_OR_DENIED);
  const { error } = await supabase.from("lessons").delete().eq("id", lid.data);
  if (error) return finish(l, home.manage, "error", courseErrorMessage(error));
  return finish(l, home.manage, "notice", "Lesson removed.");
}

// ---- learners
const publicPath = (fd: FormData) => `/courses/${encodeURIComponent(String(fd.get("academy") ?? ""))}/${encodeURIComponent(String(fd.get("course") ?? ""))}`;

export async function enrollInCourse(fd: FormData) {
  const l = localeOf(fd);
  const { supabase } = await requireUser(l);
  const id = idSchema.safeParse(fd.get("course_id"));
  if (!id.success) return finish(l, "/courses", "error", NOT_FOUND_OR_DENIED);
  const { error } = await supabase.rpc("enroll_in_course", { p_course: id.data });
  if (error) return finish(l, publicPath(fd), "error", courseErrorMessage(error));
  return finish(l, publicPath(fd), "notice", msg("You are enrolled. Every lesson is open to you now."));
}

export async function leaveCourse(fd: FormData) {
  const l = localeOf(fd);
  const { supabase } = await requireUser(l);
  const id = idSchema.safeParse(fd.get("course_id"));
  if (!id.success) return finish(l, "/courses", "error", NOT_FOUND_OR_DENIED);
  const { error } = await supabase.rpc("leave_course", { p_course: id.data });
  if (error) return finish(l, publicPath(fd), "error", courseErrorMessage(error));
  return finish(l, publicPath(fd), "notice", msg("You left the course. You can enroll again any time."));
}
