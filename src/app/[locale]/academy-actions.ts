"use server";
import { requireUser } from "@/lib/auth/session";
import { academyErrorMessage, academyProfileSchema } from "@/modules/academies/schemas";
import { answersFromForm, pendingNote, registerAcademyFormSchema } from "@/modules/academy-platform/schemas";
import { readRegistration } from "@/modules/academy-platform/profile";
import { saveRegistrationDetails } from "@/modules/academy-platform/pending";
import { idSchema } from "@/modules/catalog/schemas";
import { NOT_FOUND_OR_DENIED } from "@/modules/catalog/errors";
import { finish, localeOf, raw } from "./admin/action-utils";
import { isAcademyMode } from "@/lib/site-mode";

// Registration goes through register_academy() (validates, caps, audits, makes the caller owner). Profile edits are plain
// updates: RLS lets only that academy's staff write, and a trigger blocks status/owner/slug changes.

export async function registerAcademy(fd: FormData) {
  const l = localeOf(fd);
  // The academy's own site runs one academy: nobody registers another here, whatever they post.
  if (isAcademyMode()) return finish(l, "/account", "error", NOT_FOUND_OR_DENIED);
  const { supabase, user } = await requireUser(l);
  const parsed = registerAcademyFormSchema.safeParse(answersFromForm(fd));
  if (!parsed.success) return finish(l, "/academy/register", "error", parsed.error.issues[0]?.message ?? "Check the form and try again.");
  const d = parsed.data;
  const { data, error } = await supabase.rpc("register_academy", { p_name: d.academy_name, p_slug: d.slug });
  if (error || !data) return finish(l, "/academy/register", "error", academyErrorMessage(error));
  // The answers are saved best effort (and only the older fields if migration 28 has not been run); the owner can edit them under Settings.
  await saveRegistrationDetails(supabase, String(data), readRegistration(pendingNote(d), d.academy_name, d.slug), user.email ?? null);
  // Kept privately so the platform team can reach the owner; never shown on the public page unless the owner ticked the box.
  await supabase.from("profiles").update({ phone: d.whatsapp }).eq("id", user.id).is("phone", null);
  // Whatever was waiting from the sign-up page is now settled, so it must not create a second academy later.
  await supabase.auth.updateUser({ data: { pending_academy: null } });
  const { data: row } = await supabase.from("academies").select("slug").eq("id", data).maybeSingle();
  // The dashboard opens with a one-time "Congratulations" (the status banner there already says it is waiting for review).
  return row ? finish(l, `/academy/${row.slug}`, "welcome", "1") : finish(l, "/academy", "notice", "Thank you. Your academy is waiting for review. We will update its status here.");
}

export async function resubmitAcademy(fd: FormData) {
  const l = localeOf(fd);
  const { supabase } = await requireUser(l);
  const id = idSchema.safeParse(fd.get("id"));
  if (!id.success) return finish(l, "/academy", "error", NOT_FOUND_OR_DENIED);
  const { data: current } = await supabase.from("academies").select("slug").eq("id", id.data).maybeSingle();
  const back = current ? `/academy/${current.slug}` : "/academy";
  const { error } = await supabase.rpc("resubmit_academy", { p_academy: id.data });
  if (error) return finish(l, back, "error", academyErrorMessage(error));
  return finish(l, back, "notice", "Sent for review again. We will update the status here.");
}

export async function updateAcademyProfile(fd: FormData) {
  const l = localeOf(fd);
  const { supabase } = await requireUser(l);
  const id = idSchema.safeParse(fd.get("id"));
  if (!id.success) return finish(l, "/academy", "error", NOT_FOUND_OR_DENIED);
  const { data: current } = await supabase.from("academies").select("slug").eq("id", id.data).maybeSingle();
  if (!current) return finish(l, "/academy", "error", NOT_FOUND_OR_DENIED);
  const back = `/academy/${current.slug}`;
  const parsed = academyProfileSchema.safeParse(raw(fd));
  if (!parsed.success) return finish(l, back, "error", parsed.error.issues[0]?.message ?? "Check the form and try again.");
  const { data, error } = await supabase.from("academies").update(parsed.data).eq("id", id.data).select("id");
  if (error) return finish(l, back, "error", academyErrorMessage(error));
  if (!data?.length) return finish(l, back, "error", NOT_FOUND_OR_DENIED);
  return finish(l, back, "notice", "Saved.");
}
