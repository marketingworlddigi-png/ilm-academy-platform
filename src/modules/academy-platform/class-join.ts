import "server-only";
import { createClient } from "@/lib/supabase/server";
import { joinState, STUDENT_OPENS_BEFORE_MIN, type JoinState } from "@/lib/class-window";
import { call } from "./data";

/** What the join page needs to know about one class and one person. The link is only ever filled when the state is "open". */
export type JoinResult = {
  state: JoinState | "not_found";
  link: string | null;
  /** The person teaches this batch or runs classes for the academy. They wait for the window like a student, but are not shut out once the class is over. */
  host: boolean;
  title: string | null;
  batch: string | null;
  starts_at: string | null;
  ends_at: string | null;
};

const NOT_FOUND: JoinResult = { state: "not_found", link: null, host: false, title: null, batch: null, starts_at: null, ends_at: null };
const isHttps = (u: unknown): u is string => typeof u === "string" && /^https:\/\/\S+$/.test(u);

/**
 * Asks the database (migration 68) whether this person may join the class now, and where to. It also records that a student clicked in.
 * Before that migration is run the same answer is worked out here from what row-level security lets the person read: their own
 * classes (and the batch link) and nothing else, so an outsider still gets "not found". Nothing is recorded in that case.
 */
export async function joinClass(sessionId: string, now: number): Promise<JoinResult> {
  const fromDb = await call<JoinResult>("class_join", { p_session: sessionId, p_minutes_before: STUDENT_OPENS_BEFORE_MIN });
  if (fromDb && typeof fromDb.state === "string") {
    return { ...NOT_FOUND, ...fromDb, link: fromDb.state === "open" && isHttps(fromDb.link) ? fromDb.link : null };
  }

  const supabase = await createClient();
  const { data: s } = await supabase.from("class_sessions")
    .select("id, batch_id, title, starts_at, ends_at, join_url, status, academy_batches(name, join_url)").eq("id", sessionId).maybeSingle();
  if (!s) return NOT_FOUND;
  const b = [s.academy_batches].flat()[0];
  const { data: isHost } = await supabase.rpc("can_run_batch", { p_batch: s.batch_id });
  const host = isHost === true;
  const link = isHttps(s.join_url) ? s.join_url : isHttps(b?.join_url) ? b.join_url : null;
  const state = joinState({ now, startsAt: s.starts_at, endsAt: s.ends_at, status: String(s.status), link, host });
  return {
    state, link: state === "open" ? link : null, host, title: String(s.title), batch: b?.name ? String(b.name) : null,
    starts_at: String(s.starts_at), ends_at: String(s.ends_at),
  };
}
