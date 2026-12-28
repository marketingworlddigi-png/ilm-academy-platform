"use server";
import { z } from "zod";
import { requireUser } from "@/lib/auth/session";
import { msg } from "@/lib/i18n/format";
import { NOT_FOUND_OR_DENIED } from "@/modules/catalog/errors";
import { idSchema } from "@/modules/catalog/schemas";
import { platformErrorMessage } from "@/modules/academy-platform/errors";
import { RELATIONS } from "@/modules/academy-platform/parent-labels";
import { finish, localeOf, raw } from "./admin/action-utils";
import { academyCtx, firstIssue } from "./academy-ctx";

// Parent codes: the academy makes one for a student and ends links; the parent enters the code and may leave. The database checks who may do
// each, so these only read the form and report the answer.

const createSchema = z.object({
  student_id: z.uuid("Choose a student from the list"),
  relation: z.enum(RELATIONS as [string, ...string[]], { error: "Choose father, mother or guardian" }),
});

export async function createParentCode(fd: FormData) {
  const { l, supabase, academyId, base } = await academyCtx(fd);
  const here = `${base}/parents`;
  const parsed = createSchema.safeParse(raw(fd));
  if (!parsed.success) return finish(l, here, "error", firstIssue(parsed.error));
  const { data, error } = await supabase.rpc("create_parent_link", { p_academy: academyId, p_student: parsed.data.student_id, p_relation: parsed.data.relation });
  if (error) return finish(l, here, "error", platformErrorMessage(error));
  const code = String((data as { code?: string } | null)?.code ?? "");
  return finish(l, here, "notice", `Code ${code.slice(0, 4)}-${code.slice(4)} created. Send it to the parent. It works once and lapses in 14 days.`);
}

/** The academy ends a link or withdraws a code nobody used. */
export async function endParentLink(fd: FormData) {
  const { l, supabase, base } = await academyCtx(fd);
  const here = `${base}/parents`;
  const link = idSchema.safeParse(fd.get("link_id"));
  if (!link.success) return finish(l, here, "error", NOT_FOUND_OR_DENIED);
  const { error } = await supabase.rpc("revoke_parent_link", { p_link: link.data });
  if (error) return finish(l, here, "error", platformErrorMessage(error));
  return finish(l, here, "notice", "Done. That parent can no longer see this student.");
}

// ------------------------------------------------------------------ the parent's side (shown in the parent's language)

const PARENT = "/parent";

export async function claimParentCode(fd: FormData) {
  const l = localeOf(fd);
  const { supabase } = await requireUser(l);
  const code = String(fd.get("code") ?? "").replace(/[^A-Za-z0-9]/g, "");
  if (code.length !== 8) return finish(l, PARENT, "error", msg("Enter the 8-character code the academy gave you."));
  const { data, error } = await supabase.rpc("claim_parent_link", { p_code: code });
  if (error) return finish(l, PARENT, "error", platformErrorMessage(error));
  if (!data) return finish(l, PARENT, "error", msg("That code is not valid. It may have been used already, or it may have lapsed. Ask the academy for a new one."));
  return finish(l, `${PARENT}/${String(data)}`, "notice", msg("Linked. You can now follow your child here."));
}

export async function leaveParentLink(fd: FormData) {
  const l = localeOf(fd);
  const { supabase } = await requireUser(l);
  const link = idSchema.safeParse(fd.get("link_id"));
  if (!link.success) return finish(l, PARENT, "error", msg("That link was not found."));
  const { error } = await supabase.rpc("revoke_parent_link", { p_link: link.data });
  if (error) return finish(l, PARENT, "error", platformErrorMessage(error));
  return finish(l, PARENT, "notice", msg("You no longer follow this student."));
}
