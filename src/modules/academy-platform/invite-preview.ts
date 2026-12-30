import type { SupabaseClient } from "@supabase/supabase-js";

// What a team invitation is for, in words, before the person signs in. The invitation page, the sign-in page and the registration page
// all use it, so the same sentence greets the person at every step. The database answers only with the academy's name, the role and the
// state of the link (migration 64); it never returns the invited address.

export type InviteKind = "teacher" | "helper" | "administrator";
export type InviteState = "ok" | "used" | "revoked" | "expired" | "closed" | "unknown";
export type InvitePreview = { state: InviteState; academy: string | null; kind: InviteKind | null; title: string | null };

const STATES: InviteState[] = ["ok", "used", "revoked", "expired", "closed", "unknown"];

/** The three things an invitation can be for. A full administrator and a limited helper share a database role; the scopes tell them apart. */
export function inviteKind(role: string, scoped: boolean): InviteKind {
  if (role === "instructor") return "teacher";
  return scoped ? "helper" : "administrator";
}

/** "a teacher", "an administrator", "a helper (Accountant)". With no kind known: "a member of the team". */
export function inviteRoleWords(kind: InviteKind | null, title?: string | null): string {
  if (!kind) return "a member of the team";
  const base = kind === "administrator" ? "an administrator" : kind === "helper" ? "a helper" : "a teacher";
  return kind === "helper" && title ? `${base} (${title})` : base;
}

/** The sentence for a link that cannot be used. Plain, and always ends with what to do next. */
export function inviteProblem(state: InviteState): string {
  switch (state) {
    case "used": return "This invitation has already been used. If that was you, sign in to reach the academy. If not, ask the academy to send a new one.";
    case "revoked": return "The academy has withdrawn this invitation. Ask them to send you a new one.";
    case "expired": return "This invitation has expired. Invitations last 14 days. Ask the academy to send you a new one.";
    case "closed": return "This academy is not open yet. Try the link again once they tell you it is ready.";
    default: return "This invitation link is not valid. Check that you copied all of it, or ask the academy to send you a new one.";
  }
}

/** Reads the preview. Returns null when it cannot be read (migration 64 not run yet, or the database is busy): pages then use general wording. */
export async function getInvitePreview(supabase: SupabaseClient, token: string | null): Promise<InvitePreview | null> {
  if (!token) return null;
  try {
    const { data, error } = await supabase.rpc("invite_preview", { p_token: token });
    if (error || !data || typeof data !== "object") return null;
    const d = data as Record<string, unknown>;
    const state = STATES.includes(d.state as InviteState) ? (d.state as InviteState) : "unknown";
    const role = typeof d.role === "string" ? d.role : null;
    return {
      state,
      academy: typeof d.academy === "string" ? d.academy : null,
      kind: role ? inviteKind(role, d.scoped === true) : null,
      title: typeof d.title === "string" ? d.title : null,
    };
  } catch {
    return null;
  }
}
