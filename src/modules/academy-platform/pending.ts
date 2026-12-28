import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { academyErrorMessage, registerAcademySchema } from "@/modules/academies/schemas";
import { baseColumns, profileColumns, readRegistration, type Registration } from "./profile";

/**
 * Someone who registers an academy from the sign-up page has no session until they confirm their email. So everything they told us
 * about the academy (name, web address, what it teaches, contact choices) waits in their account's metadata (`pending_academy`) and
 * is turned into a real academy the first time they are signed in. The database still validates everything; the metadata is only a
 * note of what they asked for.
 */
export type PendingAcademy = Registration;

export function readPending(meta: Record<string, unknown> | null | undefined): PendingAcademy | null {
  const p = meta?.pending_academy;
  if (!p || typeof p !== "object") return null;
  const v = p as Record<string, unknown>;
  const parsed = registerAcademySchema.safeParse({ name: v.name, slug: v.slug });
  if (!parsed.success) return null;
  return readRegistration(v, parsed.data.name, parsed.data.slug);
}

export type FinishResult =
  | { state: "none" }
  | { state: "done"; slug: string }
  | { state: "failed"; error: string; pending: PendingAcademy };

/**
 * Saves what the owner told us on a freshly created academy. Best effort, and in two tries: the new answers need migration 28, so if
 * the whole update is refused (the migration has not been run on this project) the older contact fields are saved on their own.
 * The owner can edit all of it under Settings afterwards, so a failure here never blocks registration.
 *
 * The WhatsApp number is kept in two places on purpose. If the owner ticked "show it", it is also a public contact detail on the
 * academy. Either way it is saved privately on the owner's own membership (migration 28), because anyone can read an active
 * academy's row and a number the owner chose not to publish must not be in it. That second save is skipped quietly if the
 * migration has not been run.
 */
export async function saveRegistrationDetails(supabase: SupabaseClient, academyId: string, r: Registration, email: string | null) {
  const base = baseColumns(r, email);
  const full = await supabase.from("academies").update({ ...base, ...profileColumns(r) }).eq("id", academyId);
  if (full.error && Object.keys(base).length) await supabase.from("academies").update(base).eq("id", academyId);
  if (r.whatsapp) await supabase.rpc("set_owner_phone", { p_academy: academyId, p_phone: r.whatsapp });
}

/** Creates the academy the signed-in person asked for at sign-up. Safe to call twice: the second call finds the first one's work. */
export async function finishPendingAcademy(supabase: SupabaseClient): Promise<FinishResult> {
  const { data } = await supabase.auth.getUser();
  const user = data.user;
  const pending = readPending(user?.user_metadata);
  if (!user || !pending) return { state: "none" };

  const { data: id, error } = await supabase.rpc("register_academy", { p_name: pending.name, p_slug: pending.slug });
  let academyId = typeof id === "string" ? id : null;
  if (error || !academyId) {
    // A double click, or a second tab, may already have created it. If this person owns that address there is nothing left to do.
    const { data: mine } = await supabase.from("academies").select("id").eq("slug", pending.slug).eq("owner_id", user.id).is("deleted_at", null).maybeSingle();
    if (!mine) return { state: "failed", error: academyErrorMessage(error), pending };
    academyId = mine.id as string;
  } else {
    await saveRegistrationDetails(supabase, academyId, pending, user.email ?? null);
  }
  await supabase.auth.updateUser({ data: { pending_academy: null } });
  return { state: "done", slug: pending.slug };
}
