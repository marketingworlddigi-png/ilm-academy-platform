"use server";
import { requireUser } from "@/lib/auth/session";
import { platformErrorMessage } from "@/modules/academy-platform/errors";
import { finish, localeOf } from "./admin/action-utils";

/** Joins the team of the academy that issued the link. The token is single-use and checked by the database, not here. */
export async function acceptInvite(fd: FormData) {
  const l = localeOf(fd);
  const { supabase, user } = await requireUser(l);
  const token = String(fd.get("token") ?? "");
  if (!/^[0-9a-f]{64}$/.test(token)) return finish(l, "/account", "error", "This invitation link is not valid. Ask the academy for a new one.");
  const { data: academyId, error } = await supabase.rpc("accept_invite", { p_token: token });
  // A refusal goes back to the invitation itself, which says in words what is wrong with it, not to the student's page.
  if (error) return finish(l, `/invite/${token}`, "error", platformErrorMessage(error));
  const { data: academy } = await supabase.from("academies").select("slug, name").eq("id", String(academyId)).maybeSingle();
  const { data: mine } = academy
    ? await supabase.from("memberships").select("role").eq("academy_id", String(academyId)).eq("user_id", user.id).eq("status", "active").in("role", ["academy_owner", "academy_admin", "instructor"])
    : { data: null };
  const name = academy?.name ?? "the academy";
  // Each role lands where its work is: administrators on the academy's dashboard, teachers on My classes. The student pages are not theirs.
  const roles = new Set((mine ?? []).map((m) => String(m.role)));
  const destination = academy && (roles.has("academy_owner") || roles.has("academy_admin")) ? `/academy/${academy.slug}` : roles.has("instructor") ? "/my-classes" : "/account";
  return finish(l, destination, "notice", `You have joined ${name}.`);
}
