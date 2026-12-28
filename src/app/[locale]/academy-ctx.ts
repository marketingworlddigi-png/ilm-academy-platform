import { requireUser } from "@/lib/auth/session";
import { NOT_FOUND_OR_DENIED } from "@/modules/catalog/errors";
import { idSchema } from "@/modules/catalog/schemas";
import { finish, localeOf } from "./admin/action-utils";

// Shared by the academy server actions (not a "use server" file, so it can export plain helpers).

export const firstIssue = (e: { issues: { message: string }[] }) => e.issues[0]?.message ?? "Check the form and try again.";

/** Finds the academy a form names by `academy_id` and the page slug to come back to. Anything wrong ends in a redirect. */
export async function academyCtx(fd: FormData) {
  const l = localeOf(fd);
  const { supabase, user } = await requireUser(l);
  const id = idSchema.safeParse(fd.get("academy_id"));
  const { data } = id.success ? await supabase.from("academies").select("slug").eq("id", id.data).maybeSingle() : { data: null };
  if (!id.success || !data) return finish(l, "/academy", "error", NOT_FOUND_OR_DENIED);
  return { l, supabase, user, academyId: id.data, base: `/academy/${data.slug}` };
}
